import { randomUUID } from "node:crypto";
import type { PlanDefinition } from "@nulrix/core";
import {
	type AppManifest,
	canonicalManifest,
	isAppCategory,
	isAppVisibility,
	isValidSlug,
	manifestChecksum,
	slugifyName,
	validateAppManifest,
} from "@nulrix/registry";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { and, desc, eq, like, or, type SQL, sql } from "drizzle-orm";
import { recordAudit } from "./audit";
import { getAuth } from "./auth";
import { db } from "./db";
import { recordEvent } from "./events";
import { getPlanForUser } from "./plans";
import { app, appRelease, user } from "./schema";

export class AppError extends Error {
	constructor(
		message: string,
		readonly status: number,
	) {
		super(message);
		this.name = "AppError";
	}
}

type AppRow = typeof app.$inferSelect;
type ReleaseRow = typeof appRelease.$inferSelect;

function parseTags(value: string): string[] {
	try {
		const parsed = JSON.parse(value);
		return Array.isArray(parsed)
			? parsed.filter((tag): tag is string => typeof tag === "string")
			: [];
	} catch {
		return [];
	}
}

function parseManifest(value: string | null): AppManifest | null {
	if (!value) return null;
	try {
		return JSON.parse(value) as AppManifest;
	} catch {
		return null;
	}
}

export function serializeApp(
	row: AppRow,
	ownerName: string | null,
	isOwner: boolean,
) {
	return {
		id: row.id,
		slug: row.slug,
		name: row.name,
		description: row.description,
		visibility: row.visibility as "public" | "private" | "unlisted",
		status: row.status as "draft" | "published",
		category: row.category as
			| "agent"
			| "automation"
			| "finance"
			| "messaging"
			| "developer-tools"
			| "other"
			| null,
		tags: parseTags(row.tags),
		homepage_url: row.homepageUrl,
		repository_url: row.repositoryUrl,
		readme: row.readme,
		latest_version: row.latestVersion,
		manifest: parseManifest(row.latestManifest),
		owner: ownerName,
		is_owner: isOwner,
		created_at: row.createdAt?.toISOString() ?? null,
		updated_at: row.updatedAt?.toISOString() ?? null,
		published_at: row.publishedAt?.toISOString() ?? null,
	};
}

export type AppView = ReturnType<typeof serializeApp>;

function serializeRelease(row: ReleaseRow) {
	return {
		id: row.id,
		version: row.version,
		checksum: row.checksum,
		changelog: row.changelog,
		manifest: parseManifest(row.manifest),
		published_at: row.publishedAt?.toISOString() ?? null,
	};
}

function cleanSearch(value: string | undefined): string | null {
	if (!value) return null;
	const cleaned = value.trim().replace(/[%_]/g, "").slice(0, 80);
	return cleaned ? `%${cleaned}%` : null;
}

export async function listApps(input: {
	callerId?: string;
	mine?: boolean;
	q?: string;
	category?: string;
	limit: number;
	offset: number;
}): Promise<AppView[]> {
	if (input.mine && !input.callerId) {
		throw new AppError("Sign in to list your apps.", 401);
	}
	const conditions: SQL[] = [];
	if (input.mine && input.callerId) {
		conditions.push(eq(app.userId, input.callerId));
	} else {
		conditions.push(eq(app.status, "published"));
		conditions.push(eq(app.visibility, "public"));
	}
	const pattern = cleanSearch(input.q);
	if (pattern) {
		const match = or(
			like(app.name, pattern),
			like(app.slug, pattern),
			like(app.description, pattern),
		);
		if (match) conditions.push(match);
	}
	if (input.category) {
		if (!isAppCategory(input.category)) {
			throw new AppError("Unknown app category.", 400);
		}
		conditions.push(eq(app.category, input.category));
	}
	const rows = await db
		.select({ app, ownerName: user.name })
		.from(app)
		.innerJoin(user, eq(app.userId, user.id))
		.where(and(...conditions))
		.orderBy(desc(app.updatedAt))
		.limit(input.limit)
		.offset(input.offset);
	return rows.map((row) =>
		serializeApp(
			row.app,
			row.ownerName,
			input.callerId !== undefined && row.app.userId === input.callerId,
		),
	);
}

async function findApp(slug: string) {
	const [row] = await db
		.select({ app, ownerName: user.name })
		.from(app)
		.innerJoin(user, eq(app.userId, user.id))
		.where(eq(app.slug, slug))
		.limit(1);
	return row ?? null;
}

function assertVisible(
	row: { app: AppRow; ownerName: string },
	callerId?: string,
) {
	const isOwner = callerId !== undefined && row.app.userId === callerId;
	const discoverable =
		row.app.status === "published" && row.app.visibility !== "private";
	if (!discoverable && !isOwner) {
		throw new AppError("App not found.", 404);
	}
}

export async function getApp(
	slug: string,
	callerId?: string,
): Promise<AppView> {
	const row = await findApp(slug);
	if (!row) throw new AppError("App not found.", 404);
	assertVisible(row, callerId);
	return serializeApp(
		row.app,
		row.ownerName,
		callerId !== undefined && row.app.userId === callerId,
	);
}

function bodyObject(body: unknown): Record<string, unknown> {
	if (!body || typeof body !== "object" || Array.isArray(body)) {
		throw new AppError("Body must be a JSON object.", 400);
	}
	return body as Record<string, unknown>;
}

function has(raw: Record<string, unknown>, key: string): boolean {
	return Object.hasOwn(raw, key);
}

function textField(
	raw: Record<string, unknown>,
	key: string,
	min: number,
	max: number,
): string | undefined {
	if (!has(raw, key)) return undefined;
	const value = raw[key];
	if (typeof value !== "string") {
		throw new AppError(`${key} must be text.`, 400);
	}
	const trimmed = value.trim();
	if (trimmed.length < min || trimmed.length > max) {
		throw new AppError(`${key} must be ${min} to ${max} characters.`, 400);
	}
	return trimmed;
}

function urlField(
	raw: Record<string, unknown>,
	key: string,
): string | null | undefined {
	if (!has(raw, key)) return undefined;
	const value = raw[key];
	if (value === null || value === "") return null;
	if (typeof value !== "string") {
		throw new AppError(`${key} must be a URL.`, 400);
	}
	const trimmed = value.trim();
	if (trimmed.length > 300) {
		throw new AppError(`${key} must be 300 characters or fewer.`, 400);
	}
	try {
		const url = new URL(trimmed);
		const ok =
			url.protocol === "https:" ||
			(url.protocol === "http:" &&
				(url.hostname === "localhost" || url.hostname === "127.0.0.1"));
		if (!ok) throw new Error("invalid");
	} catch {
		throw new AppError(`${key} must be an https URL.`, 400);
	}
	return trimmed;
}

function categoryField(
	raw: Record<string, unknown>,
): string | null | undefined {
	if (!has(raw, "category")) return undefined;
	const value = raw.category;
	if (value === null || value === "") return null;
	if (!isAppCategory(value)) {
		throw new AppError("Unknown app category.", 400);
	}
	return value;
}

async function countApps(userId: string): Promise<number> {
	const [row] = await db
		.select({ count: sql<number>`count(*)` })
		.from(app)
		.where(eq(app.userId, userId));
	return Number(row?.count ?? 0);
}

export async function createApp(input: {
	userId: string;
	ownerName: string;
	plan: PlanDefinition;
	body: unknown;
}): Promise<AppView> {
	const raw = bodyObject(input.body);
	const name = textField(raw, "name", 2, 80);
	if (!name) throw new AppError("name is required.", 400);
	let slug = textField(raw, "slug", 2, 48)?.toLowerCase();
	slug = slug || slugifyName(name);
	if (!isValidSlug(slug)) {
		throw new AppError(
			"slug must be 2 to 48 lowercase letters, digits, or single hyphens.",
			400,
		);
	}
	const description = textField(raw, "description", 0, 500) ?? "";
	let visibility = "public";
	if (has(raw, "visibility")) {
		if (!isAppVisibility(raw.visibility)) {
			throw new AppError(
				"visibility must be public, private, or unlisted.",
				400,
			);
		}
		visibility = raw.visibility;
	}
	const category = categoryField(raw) ?? null;
	const homepageUrl = urlField(raw, "homepageUrl") ?? null;
	const repositoryUrl = urlField(raw, "repositoryUrl") ?? null;
	const readme = textField(raw, "readme", 0, 20_000) ?? "";

	if ((await countApps(input.userId)) >= input.plan.limits.apps) {
		throw new AppError(
			`The ${input.plan.name} plan includes up to ${input.plan.limits.apps} apps. Upgrade to add more.`,
			403,
		);
	}
	const [existing] = await db
		.select({ id: app.id })
		.from(app)
		.where(eq(app.slug, slug))
		.limit(1);
	if (existing) {
		throw new AppError("That app slug is already taken.", 409);
	}
	const now = new Date();
	const row: AppRow = {
		id: `app-${randomUUID().slice(0, 10)}`,
		userId: input.userId,
		slug,
		name,
		description,
		visibility,
		status: "draft",
		category,
		tags: "[]",
		homepageUrl,
		repositoryUrl,
		readme,
		latestVersion: null,
		latestManifest: null,
		createdAt: now,
		updatedAt: now,
		publishedAt: null,
	};
	try {
		await db.insert(app).values(row);
	} catch (error) {
		if (String(error).includes("UNIQUE")) {
			throw new AppError("That app slug is already taken.", 409);
		}
		throw error;
	}
	await recordAudit({
		userId: input.userId,
		action: "app.created",
		target: row.id,
		metadata: { slug, visibility },
	});
	await recordEvent({
		userId: input.userId,
		type: "app.created",
		target: row.id,
		payload: { slug, visibility },
	});
	return serializeApp(row, input.ownerName, true);
}

async function ownedApp(slug: string, userId: string) {
	const row = await findApp(slug);
	if (!row) throw new AppError("App not found.", 404);
	if (row.app.userId !== userId) {
		throw new AppError("Only the app owner can change it.", 403);
	}
	return row;
}

export async function updateApp(input: {
	userId: string;
	slug: string;
	body: unknown;
}): Promise<AppView> {
	const row = await ownedApp(input.slug, input.userId);
	const raw = bodyObject(input.body);
	const updates: Partial<AppRow> = {};
	const name = textField(raw, "name", 2, 80);
	if (name !== undefined) updates.name = name;
	const description = textField(raw, "description", 0, 500);
	if (description !== undefined) updates.description = description;
	if (has(raw, "visibility")) {
		if (!isAppVisibility(raw.visibility)) {
			throw new AppError(
				"visibility must be public, private, or unlisted.",
				400,
			);
		}
		updates.visibility = raw.visibility;
	}
	const category = categoryField(raw);
	if (category !== undefined) updates.category = category;
	const homepageUrl = urlField(raw, "homepageUrl");
	if (homepageUrl !== undefined) updates.homepageUrl = homepageUrl;
	const repositoryUrl = urlField(raw, "repositoryUrl");
	if (repositoryUrl !== undefined) updates.repositoryUrl = repositoryUrl;
	const readme = textField(raw, "readme", 0, 20_000);
	if (readme !== undefined) updates.readme = readme;
	if (Object.keys(updates).length === 0) {
		return serializeApp(row.app, row.ownerName, true);
	}
	const [updated] = await db
		.update(app)
		.set({ ...updates, updatedAt: new Date() })
		.where(eq(app.id, row.app.id))
		.returning();
	if (!updated) throw new AppError("App not found.", 404);
	await recordAudit({
		userId: input.userId,
		action: "app.updated",
		target: updated.id,
		metadata: { slug: updated.slug, fields: Object.keys(updates) },
	});
	await recordEvent({
		userId: input.userId,
		type: "app.updated",
		target: updated.id,
		payload: { slug: updated.slug },
	});
	return serializeApp(updated, row.ownerName, true);
}

export async function publishApp(input: {
	userId: string;
	slug: string;
	body: unknown;
}): Promise<{ app: AppView; release: ReturnType<typeof serializeRelease> }> {
	const row = await ownedApp(input.slug, input.userId);
	const raw = bodyObject(input.body);
	const validation = validateAppManifest(raw.manifest);
	if (!validation.ok) {
		throw new AppError(`Invalid manifest: ${validation.errors.join(" ")}`, 400);
	}
	const manifest = validation.manifest;
	if (manifest.slug !== row.app.slug) {
		throw new AppError(
			`Manifest slug ${manifest.slug} does not match app slug ${row.app.slug}.`,
			400,
		);
	}
	const changelog = textField(raw, "changelog", 0, 2000) ?? "";
	const readme = textField(raw, "readme", 0, 20_000);

	const [existing] = await db
		.select({ id: appRelease.id })
		.from(appRelease)
		.where(
			and(
				eq(appRelease.appId, row.app.id),
				eq(appRelease.version, manifest.version),
			),
		)
		.limit(1);
	if (existing) {
		throw new AppError(
			`Version ${manifest.version} is already published for ${row.app.slug}.`,
			409,
		);
	}
	const now = new Date();
	const checksum = manifestChecksum(manifest);
	const manifestJson = canonicalManifest(manifest);
	const release: ReleaseRow = {
		id: `rel-${randomUUID().slice(0, 10)}`,
		appId: row.app.id,
		version: manifest.version,
		checksum,
		manifest: manifestJson,
		changelog,
		publishedAt: now,
	};
	try {
		await db.insert(appRelease).values(release);
	} catch (error) {
		if (String(error).includes("UNIQUE")) {
			throw new AppError(
				`Version ${manifest.version} is already published for ${row.app.slug}.`,
				409,
			);
		}
		throw error;
	}
	const existingTags = parseTags(row.app.tags);
	const [updated] = await db
		.update(app)
		.set({
			name: manifest.name,
			description: manifest.description,
			status: "published",
			category: manifest.category ?? row.app.category,
			tags: JSON.stringify(manifest.tags ?? existingTags),
			homepageUrl: manifest.homepageUrl ?? row.app.homepageUrl,
			repositoryUrl: manifest.repositoryUrl ?? row.app.repositoryUrl,
			readme: readme ?? row.app.readme,
			latestVersion: manifest.version,
			latestManifest: manifestJson,
			publishedAt: now,
			updatedAt: now,
		})
		.where(eq(app.id, row.app.id))
		.returning();
	if (!updated) throw new AppError("App not found.", 404);
	await recordAudit({
		userId: input.userId,
		action: "app.published",
		target: updated.id,
		metadata: {
			slug: updated.slug,
			version: manifest.version,
			checksum,
		},
	});
	await recordEvent({
		userId: input.userId,
		type: "app.published",
		target: updated.id,
		payload: { slug: updated.slug, version: manifest.version, checksum },
	});
	return {
		app: serializeApp(updated, row.ownerName, true),
		release: serializeRelease(release),
	};
}

export async function listAppReleases(slug: string, callerId?: string) {
	const row = await findApp(slug);
	if (!row) throw new AppError("App not found.", 404);
	assertVisible(row, callerId);
	const rows = await db
		.select()
		.from(appRelease)
		.where(eq(appRelease.appId, row.app.id))
		.orderBy(desc(appRelease.publishedAt))
		.limit(100);
	return rows.map(serializeRelease);
}

export type AppsPageData = {
	signedIn: boolean;
	plan: { id: string; name: string; apps: number } | null;
	publicApps: AppView[];
	ownedApps: AppView[];
};

export const getAppsPageFn = createServerFn({ method: "GET" }).handler(
	async (): Promise<AppsPageData> => {
		let sessionUser: { id: string; name: string } | null = null;
		try {
			const session = await getAuth().api.getSession({
				headers: getRequestHeaders(),
			});
			if (session) {
				sessionUser = { id: session.user.id, name: session.user.name };
			}
		} catch {
			sessionUser = null;
		}
		const publicApps = await listApps({
			callerId: sessionUser?.id,
			limit: 50,
			offset: 0,
		});
		if (!sessionUser) {
			return {
				signedIn: false,
				plan: null,
				publicApps,
				ownedApps: [],
			};
		}
		const plan = await getPlanForUser(sessionUser.id);
		const ownedApps = await listApps({
			callerId: sessionUser.id,
			mine: true,
			limit: 100,
			offset: 0,
		});
		return {
			signedIn: true,
			plan: { id: plan.id, name: plan.name, apps: plan.limits.apps },
			publicApps,
			ownedApps,
		};
	},
);

async function requireSessionUser() {
	const session = await getAuth().api.getSession({
		headers: getRequestHeaders(),
	});
	if (!session) throw new Error("Not signed in.");
	return session.user;
}

export const createAppFn = createServerFn({ method: "POST" })
	.validator(
		(data: {
			name: string;
			slug?: string;
			description?: string;
			visibility?: string;
			category?: string;
			homepageUrl?: string;
			repositoryUrl?: string;
			readme?: string;
		}) => data,
	)
	.handler(async ({ data }): Promise<AppView> => {
		const user = await requireSessionUser();
		const plan = await getPlanForUser(user.id);
		return createApp({
			userId: user.id,
			ownerName: user.name,
			plan,
			body: data,
		});
	});

export const publishAppFn = createServerFn({ method: "POST" })
	.validator(
		(data: {
			slug: string;
			manifest: unknown;
			changelog?: string;
			readme?: string;
		}) => data,
	)
	.handler(
		async ({
			data,
		}): Promise<{
			app: AppView;
			release: ReturnType<typeof serializeRelease>;
		}> => {
			const user = await requireSessionUser();
			return publishApp({
				userId: user.id,
				slug: data.slug,
				body: {
					manifest: data.manifest,
					changelog: data.changelog,
					readme: data.readme,
				},
			});
		},
	);
