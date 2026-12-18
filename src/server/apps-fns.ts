import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import {
	type AppsPageData,
	type AppView,
	createApp,
	listAppReleases,
	listApps,
	publishApp,
	updateApp,
} from "./apps";
import { getAuth } from "./auth";
import { getPlanForUser } from "./plans";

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
		async ({ data }): Promise<Awaited<ReturnType<typeof publishApp>>> => {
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

export const updateAppFn = createServerFn({ method: "POST" })
	.validator(
		(data: {
			slug: string;
			name?: string;
			description?: string;
			visibility?: string;
			category?: string;
			homepageUrl?: string;
			repositoryUrl?: string;
		}) => data,
	)
	.handler(async ({ data }): Promise<AppView> => {
		const user = await requireSessionUser();
		const { slug, ...body } = data;
		return updateApp({ userId: user.id, slug, body });
	});

export const listAppReleasesFn = createServerFn({ method: "GET" })
	.validator((data: { slug: string }) => data)
	.handler(async ({ data }) => {
		const user = await requireSessionUser();
		return listAppReleases(data.slug, user.id);
	});
