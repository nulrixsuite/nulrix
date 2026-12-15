#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import {
	ALL_SCOPES,
	feePercentLabel,
	getPlan,
	isPlanId,
	isScope,
	PLAN_IDS,
	PLANS,
	planPriceLabel,
	type Scope,
} from "@nulrix/core";
import { validateAppManifest } from "@nulrix/registry";
import {
	NulrixApiError,
	NulrixClient,
	type RailStatus,
	type RequestOptions,
} from "@nulrix/sdk";
import {
	flagBool,
	flagInt,
	flagString,
	type ParsedArgs,
	parseArgs,
} from "./args.js";
import { clearConfig, configPath, loadConfig, saveConfig } from "./config.js";

const VERSION = "0.1.0";
const DEFAULT_HOST = "http://localhost:3006";

const HELP = `nulrix ${VERSION} — official Nulrix CLI

Usage:
  nulrix login --host <url> --key <api-key>
  nulrix logout
  nulrix whoami [--json]
  nulrix plans
  nulrix upgrade --plan <developer|team>

  nulrix keys list
  nulrix keys create --name <name> --scopes <scope,scope>
  nulrix keys revoke --id <key-id>

  nulrix inbox list [--status <status>] [--limit <n>]
  nulrix inbox send --to <npub> --subject <text> --payload <text>
  nulrix inbox update --id <intent-id> --status <status>

  nulrix mesh list [--limit <n>]
  nulrix mesh post --content <text>
  nulrix mesh reply --post <post-id> --content <text>

  nulrix subscriptions list
  nulrix subscriptions cancel --id <subscription-id>

  nulrix rails fees
  nulrix rails list [--status <status>] [--limit <n>]
  nulrix rails show --id <rail-id>
  nulrix rails create --destination <address> --amount <usd>
                      [--agent <agent-id>] [--memo <text>] [--reference <text>]
  nulrix rails update --id <rail-id> --status <status> [--detail <text>]

  nulrix audit list [--limit <n>] [--csv]

  nulrix apps list [--mine] [--q <text>] [--category <category>]
  nulrix apps show --slug <slug>
  nulrix apps create --name <name> [--slug <slug>] [--description <text>]
                    [--visibility public|private|unlisted]
                    [--category <category>] [--repo <url>] [--homepage <url>]
  nulrix apps publish [--manifest nulrix.app.json] [--changelog <text>]
                      [--readme <path>] [--slug <slug>]
  nulrix apps releases --slug <slug>

Global flags:
  --host <url>     Override the API host (env: NULRIX_HOST or NULRIX_BASE_URL)
  --key <key>      Override the API key (env: NULRIX_API_KEY or NULRIX_KEY)
  --json           Print JSON output
  --help, -h       Show help
  --version, -v    Show version

Config lives at ~/.config/nulrix/config.json with mode 0600. Override the
directory with NULRIX_CONFIG_DIR. Never commit API keys.`;

class CliError extends Error {}

function json(value: unknown): void {
	console.log(JSON.stringify(value, null, 2));
}

function table(headers: string[], rows: string[][]): void {
	if (rows.length === 0) {
		console.log("(none)");
		return;
	}
	const widths = headers.map((header, column) =>
		Math.max(header.length, ...rows.map((row) => (row[column] ?? "").length)),
	);
	const format = (cells: string[]) =>
		cells
			.map((cell, column) => (cell ?? "").padEnd(widths[column]))
			.join("  ")
			.trimEnd();
	console.log(format(headers));
	console.log(format(widths.map((width) => "-".repeat(width))));
	for (const row of rows) console.log(format(row));
}

function resolveConnection(args: ParsedArgs): {
	host: string;
	apiKey: string | undefined;
} {
	const config = loadConfig();
	const host =
		flagString(args.flags, "host") ??
		process.env.NULRIX_HOST ??
		process.env.NULRIX_BASE_URL ??
		config?.host ??
		DEFAULT_HOST;
	const apiKey =
		flagString(args.flags, "key", "api-key") ??
		process.env.NULRIX_API_KEY ??
		process.env.NULRIX_KEY ??
		config?.apiKey;
	return { host: host.replace(/\/+$/, ""), apiKey };
}

function clientFor(
	args: ParsedArgs,
	{ requireAuth = true }: { requireAuth?: boolean } = {},
): NulrixClient {
	const { host, apiKey } = resolveConnection(args);
	if (requireAuth && !apiKey) {
		throw new CliError(
			"No API key configured. Run `nulrix login --host <url> --key <api-key>` or set NULRIX_API_KEY.",
		);
	}
	return new NulrixClient({ baseUrl: host, apiKey });
}

function requestOptions(args: ParsedArgs): RequestOptions | undefined {
	const idempotencyKey = flagString(args.flags, "idempotency-key");
	return idempotencyKey ? { idempotencyKey } : undefined;
}

async function cmdLogin(args: ParsedArgs): Promise<void> {
	const key = flagString(args.flags, "key", "api-key");
	if (!key) {
		throw new CliError(
			"Pass --key <api-key>. Create a key in the workspace under API keys.",
		);
	}
	const config = loadConfig();
	const host = (
		flagString(args.flags, "host") ??
		process.env.NULRIX_HOST ??
		process.env.NULRIX_BASE_URL ??
		config?.host ??
		DEFAULT_HOST
	).replace(/\/+$/, "");
	const client = new NulrixClient({ baseUrl: host, apiKey: key });
	const me = await client.me();
	saveConfig({ host, apiKey: key });
	if (flagBool(args.flags, "json")) {
		json({ host, user: me });
		return;
	}
	console.log(`Signed in as ${me.name} <${me.email}>`);
	console.log(`Identity   ${me.npub}`);
	console.log(`Plan       ${me.plan.name}`);
	console.log(`Host       ${host}`);
	console.log(`Config     ${configPath()}`);
}

async function cmdWhoami(args: ParsedArgs): Promise<void> {
	const me = await clientFor(args).me();
	if (flagBool(args.flags, "json")) {
		json(me);
		return;
	}
	console.log(`Name       ${me.name}`);
	console.log(`Email      ${me.email}`);
	console.log(`npub       ${me.npub}`);
	console.log(`Wallet     ${me.wallet.address}`);
	console.log(`Plan       ${me.plan.name}`);
	console.log(`Key        ${me.key.name} (${me.key.id})`);
	console.log(`Scopes     ${me.key.scopes.join(", ") || "(none)"}`);
}

function cmdPlans(args: ParsedArgs): void {
	if (flagBool(args.flags, "json")) {
		json(PLAN_IDS.map((id) => PLANS[id]));
		return;
	}
	table(
		["plan", "price", "req/min", "apps", "audit", "seats", "rail fee"],
		PLAN_IDS.map((id) => {
			const plan = PLANS[id];
			return [
				plan.id,
				`${planPriceLabel(plan)}/mo`,
				String(plan.limits.requestsPerMinute),
				String(plan.limits.apps),
				`${plan.limits.auditRetentionDays}d${plan.limits.auditExport ? " + CSV" : ""}`,
				String(plan.limits.seats),
				feePercentLabel(plan.limits.transactionFeeBps),
			];
		}),
	);
}

async function cmdUpgrade(args: ParsedArgs): Promise<void> {
	const plan = flagString(args.flags, "plan");
	if (!plan || !isPlanId(plan) || plan === "free") {
		throw new CliError("Pass --plan developer or --plan team.");
	}
	const result = await clientFor(args).startSubscriptionCheckout(
		plan,
		requestOptions(args),
	);
	if (flagBool(args.flags, "json")) {
		json(result);
		return;
	}
	console.log(`Checkout started for ${getPlan(plan).name}.`);
	console.log(`Subscription ${result.id} (${result.status})`);
	console.log(`Invoice      ${result.invoice.id} · $${result.invoice.amount}`);
	if (result.invoice.payment_url) {
		console.log(`Pay          ${result.invoice.payment_url}`);
	} else {
		console.log(
			"No hosted payment link was attached (NOWPayments unavailable). Reconcile the invoice from the wallet once paid.",
		);
	}
}

async function cmdKeys(args: ParsedArgs): Promise<void> {
	const action = args.positionals[1] ?? "list";
	const client = clientFor(args);
	if (action === "list") {
		const keys = await client.listKeys({ limit: flagInt(args.flags, "limit") });
		if (flagBool(args.flags, "json")) return json(keys);
		table(
			["id", "name", "preview", "status", "scopes"],
			keys.map((key) => [
				key.id,
				key.name,
				key.preview,
				key.status,
				key.scopes.join(","),
			]),
		);
		return;
	}
	if (action === "create") {
		const name = flagString(args.flags, "name");
		const rawScopes = flagString(args.flags, "scopes");
		if (!name) throw new CliError("--name is required.");
		if (!rawScopes)
			throw new CliError("--scopes is required (comma-separated).");
		const scopes = rawScopes
			.split(",")
			.map((scope) => scope.trim())
			.filter(Boolean);
		if (scopes.some((scope) => !isScope(scope))) {
			throw new CliError(`Scopes must be drawn from: ${ALL_SCOPES.join(", ")}`);
		}
		const created = await client.createKey(
			{ name, scopes: scopes as Scope[] },
			requestOptions(args),
		);
		if (flagBool(args.flags, "json")) return json(created);
		console.log(`Created ${created.name} (${created.id}).`);
		console.log(`Secret  ${created.secret}`);
		console.log("Store this secret now; it is shown once.");
		return;
	}
	if (action === "revoke") {
		const id = flagString(args.flags, "id");
		if (!id) throw new CliError("--id is required.");
		await client.revokeKey(id);
		if (flagBool(args.flags, "json")) return json({ revoked: id });
		console.log(`Revoked ${id}.`);
		return;
	}
	throw new CliError(`Unknown keys action: ${action}`);
}

async function cmdInbox(args: ParsedArgs): Promise<void> {
	const action = args.positionals[1] ?? "list";
	const client = clientFor(args);
	if (action === "list") {
		const intents = await client.listIntents({
			status: flagString(args.flags, "status"),
			limit: flagInt(args.flags, "limit"),
		});
		if (flagBool(args.flags, "json")) return json(intents);
		table(
			["id", "status", "from", "to", "subject"],
			intents.map((intent) => [
				intent.id,
				intent.status,
				intent.from,
				intent.to,
				intent.subject,
			]),
		);
		return;
	}
	if (action === "send") {
		const to = flagString(args.flags, "to");
		if (!to) throw new CliError("--to is required.");
		const intent = await client.createIntent(
			{
				to,
				subject: flagString(args.flags, "subject"),
				payload: flagString(args.flags, "payload"),
			},
			requestOptions(args),
		);
		if (flagBool(args.flags, "json")) return json(intent);
		console.log(`Queued ${intent.id} · ${intent.status} · ${intent.transport}`);
		return;
	}
	if (action === "update") {
		const id = flagString(args.flags, "id");
		const status = flagString(args.flags, "status");
		if (!id || !status) throw new CliError("--id and --status are required.");
		const intent = await client.updateIntentStatus(id, status);
		if (flagBool(args.flags, "json")) return json(intent);
		console.log(`${intent.id} → ${intent.status}`);
		return;
	}
	throw new CliError(`Unknown inbox action: ${action}`);
}

async function cmdMesh(args: ParsedArgs): Promise<void> {
	const action = args.positionals[1] ?? "list";
	const client = clientFor(args);
	if (action === "list") {
		const posts = await client.listPosts({
			limit: flagInt(args.flags, "limit"),
		});
		if (flagBool(args.flags, "json")) return json(posts);
		table(
			["id", "author", "content"],
			posts.map((post) => [
				post.id,
				post.author,
				post.content.length > 70
					? `${post.content.slice(0, 69)}…`
					: post.content,
			]),
		);
		return;
	}
	if (action === "post") {
		const content = flagString(args.flags, "content");
		if (!content) throw new CliError("--content is required.");
		const post = await client.createPost({ content }, requestOptions(args));
		if (flagBool(args.flags, "json")) return json(post);
		console.log(`Posted ${post.id} (event ${post.nostr_event_id ?? "none"})`);
		return;
	}
	if (action === "reply") {
		const postId = flagString(args.flags, "post");
		const content = flagString(args.flags, "content");
		if (!postId || !content) {
			throw new CliError("--post and --content are required.");
		}
		const reply = await client.createReply(
			postId,
			{ content },
			requestOptions(args),
		);
		if (flagBool(args.flags, "json")) return json(reply);
		console.log(`Replied ${reply.id}`);
		return;
	}
	throw new CliError(`Unknown mesh action: ${action}`);
}

async function cmdSubscriptions(args: ParsedArgs): Promise<void> {
	const action = args.positionals[1] ?? "list";
	const client = clientFor(args);
	if (action === "list") {
		const subscriptions = await client.listSubscriptions({
			limit: flagInt(args.flags, "limit"),
		});
		if (flagBool(args.flags, "json")) return json(subscriptions);
		table(
			["id", "plan", "status", "amount", "next billing"],
			subscriptions.map((row) => [
				row.id,
				row.plan,
				row.status,
				`$${row.amount}`,
				row.next_billing_at ?? "—",
			]),
		);
		return;
	}
	if (action === "cancel") {
		const id = flagString(args.flags, "id");
		if (!id) throw new CliError("--id is required.");
		const row = await client.cancelSubscription(id);
		if (flagBool(args.flags, "json")) return json(row);
		console.log(`Canceled ${row.id}.`);
		return;
	}
	throw new CliError(`Unknown subscriptions action: ${action}`);
}

async function cmdRails(args: ParsedArgs): Promise<void> {
	const action = args.positionals[1] ?? "list";
	const client = clientFor(args);

	if (action === "fees") {
		const fees = await client.getRailFees();
		if (flagBool(args.flags, "json")) return json(fees);
		console.log(
			`Current fee ${fees.fee_percent} (${fees.fee_bps} bps) on the ${fees.plan.name} plan.`,
		);
		table(
			["plan", "fee bps", "fee"],
			fees.schedule.map((entry) => [
				entry.id,
				String(entry.fee_bps),
				entry.fee_percent,
			]),
		);
		return;
	}

	if (action === "list") {
		const rows = await client.listRailTransactions({
			status: flagString(args.flags, "status"),
			limit: flagInt(args.flags, "limit"),
		});
		if (flagBool(args.flags, "json")) return json(rows);
		table(
			["id", "direction", "status", "amount", "fee", "net", "destination"],
			rows.map((row) => [
				row.id,
				row.direction,
				row.status,
				`$${row.amount}`,
				`$${row.fee}`,
				`$${row.net}`,
				row.destination,
			]),
		);
		return;
	}

	if (action === "show") {
		const id = flagString(args.flags, "id");
		if (!id) throw new CliError("--id is required.");
		const row = await client.getRailTransaction(id);
		if (flagBool(args.flags, "json")) return json(row);
		console.log(`${row.id} · ${row.direction} · ${row.status}`);
		console.log(`Amount      $${row.amount}`);
		console.log(`Fee         $${row.fee} (${row.fee_percent})`);
		console.log(`Net         $${row.net}`);
		console.log(`Source      ${row.source_address}`);
		console.log(`Destination ${row.destination}`);
		if (row.memo) console.log(`Memo        ${row.memo}`);
		if (row.reference) console.log(`Reference   ${row.reference}`);
		if (row.agent_id) console.log(`Agent       ${row.agent_id}`);
		if (row.detail) console.log(`Detail      ${row.detail}`);
		return;
	}

	if (action === "create") {
		const destination = flagString(args.flags, "destination");
		const rawAmount = flagString(args.flags, "amount");
		if (!destination) throw new CliError("--destination is required.");
		if (!rawAmount) throw new CliError("--amount is required.");
		const amount = Number(rawAmount);
		if (!Number.isFinite(amount) || amount <= 0) {
			throw new CliError("--amount must be a number greater than zero.");
		}
		const row = await client.createRailTransaction(
			{
				destination,
				amount,
				memo: flagString(args.flags, "memo"),
				reference: flagString(args.flags, "reference"),
				agentId: flagString(args.flags, "agent"),
			},
			requestOptions(args),
		);
		if (flagBool(args.flags, "json")) return json(row);
		console.log(
			`Routed ${row.id} · $${row.amount} · fee $${row.fee} (${row.fee_percent}) · status ${row.status}`,
		);
		return;
	}

	if (action === "update") {
		const id = flagString(args.flags, "id");
		const status = flagString(args.flags, "status");
		if (!id || !status) throw new CliError("--id and --status are required.");
		if (!["pending", "settled", "failed", "refunded"].includes(status)) {
			throw new CliError(
				"--status must be pending, settled, failed, or refunded.",
			);
		}
		const row = await client.updateRailTransactionStatus(id, {
			status: status as RailStatus,
			detail: flagString(args.flags, "detail"),
		});
		if (flagBool(args.flags, "json")) return json(row);
		console.log(`${row.id} → ${row.status}`);
		return;
	}

	throw new CliError(`Unknown rails action: ${action}`);
}

async function cmdAudit(args: ParsedArgs): Promise<void> {
	const action = args.positionals[1] ?? "list";
	if (action !== "list") throw new CliError(`Unknown audit action: ${action}`);
	const client = clientFor(args);
	const params = { limit: flagInt(args.flags, "limit") };
	if (flagBool(args.flags, "csv")) {
		const csv = await client.exportActivityCsv(params);
		process.stdout.write(csv.endsWith("\n") ? csv : `${csv}\n`);
		return;
	}
	const events = await client.listActivity(params);
	if (flagBool(args.flags, "json")) return json(events);
	table(
		["id", "action", "target", "at"],
		events.map((event) => [
			event.id,
			event.action,
			event.target ?? "—",
			event.created_at ?? "—",
		]),
	);
}

function readJsonFile(path: string): unknown {
	if (!existsSync(path)) {
		throw new CliError(`Manifest not found: ${path}`);
	}
	try {
		return JSON.parse(readFileSync(path, "utf8")) as unknown;
	} catch {
		throw new CliError(`Manifest is not valid JSON: ${path}`);
	}
}

async function cmdApps(args: ParsedArgs): Promise<void> {
	const action = args.positionals[1] ?? "list";
	const mine = flagBool(args.flags, "mine");
	const client = clientFor(args, { requireAuth: action !== "list" || mine });

	if (action === "list") {
		const apps = await client.listApps({
			mine: mine || undefined,
			q: flagString(args.flags, "q"),
			category: flagString(args.flags, "category"),
			limit: flagInt(args.flags, "limit"),
		});
		if (flagBool(args.flags, "json")) return json(apps);
		table(
			["slug", "name", "version", "status", "visibility", "owner"],
			apps.map((app) => [
				app.slug,
				app.name,
				app.latest_version ?? "—",
				app.status,
				app.visibility,
				app.is_owner ? "you" : (app.owner ?? "—"),
			]),
		);
		return;
	}

	if (action === "show") {
		const slug = flagString(args.flags, "slug");
		if (!slug) throw new CliError("--slug is required.");
		const app = await client.getApp(slug);
		if (flagBool(args.flags, "json")) return json(app);
		console.log(`${app.name} (${app.slug})`);
		console.log(`Status      ${app.status} · ${app.visibility}`);
		console.log(`Version     ${app.latest_version ?? "—"}`);
		console.log(`Description ${app.description || "—"}`);
		console.log(`Owner       ${app.owner ?? "—"}`);
		return;
	}

	if (action === "create") {
		const name = flagString(args.flags, "name");
		if (!name) throw new CliError("--name is required.");
		const visibility = flagString(args.flags, "visibility");
		if (visibility && !["public", "private", "unlisted"].includes(visibility)) {
			throw new CliError("--visibility must be public, private, or unlisted.");
		}
		const app = await client.createApp(
			{
				name,
				slug: flagString(args.flags, "slug"),
				description: flagString(args.flags, "description"),
				visibility: visibility as "public" | "private" | "unlisted" | undefined,
				category: flagString(args.flags, "category") as
					| "agent"
					| "automation"
					| "finance"
					| "messaging"
					| "developer-tools"
					| "other"
					| undefined,
				repositoryUrl: flagString(args.flags, "repo", "repository"),
				homepageUrl: flagString(args.flags, "homepage"),
			},
			requestOptions(args),
		);
		if (flagBool(args.flags, "json")) return json(app);
		console.log(`Created draft ${app.slug} (${app.id}).`);
		console.log(`Publish with: nulrix apps publish --manifest nulrix.app.json`);
		return;
	}

	if (action === "publish") {
		const manifestPath =
			flagString(args.flags, "manifest") ??
			(existsSync("nulrix.app.json")
				? "nulrix.app.json"
				: existsSync("nulrix.json")
					? "nulrix.json"
					: "nulrix.app.json");
		const raw = readJsonFile(manifestPath);
		const validation = validateAppManifest(raw);
		if (!validation.ok) {
			throw new CliError(
				`Invalid manifest ${manifestPath}:\n${validation.errors
					.map((error) => `  - ${error}`)
					.join("\n")}`,
			);
		}
		const slugFlag = flagString(args.flags, "slug");
		if (slugFlag && slugFlag !== validation.manifest.slug) {
			throw new CliError(
				`--slug ${slugFlag} does not match manifest slug ${validation.manifest.slug}.`,
			);
		}
		const readmePath = flagString(args.flags, "readme");
		let readme: string | undefined;
		if (readmePath) {
			if (!existsSync(readmePath)) {
				throw new CliError(`README not found: ${readmePath}`);
			}
			readme = readFileSync(readmePath, "utf8");
		}
		const result = await client.publishApp(
			validation.manifest.slug,
			{
				manifest: validation.manifest,
				changelog: flagString(args.flags, "changelog"),
				readme,
			},
			requestOptions(args),
		);
		if (flagBool(args.flags, "json")) return json(result);
		console.log(
			`Published ${result.slug}@${result.release.version} (${result.release.id}).`,
		);
		console.log(`Checksum ${result.release.checksum}`);
		return;
	}

	if (action === "releases") {
		const slug = flagString(args.flags, "slug");
		if (!slug) throw new CliError("--slug is required.");
		const releases = await client.listAppReleases(slug);
		if (flagBool(args.flags, "json")) return json(releases);
		table(
			["version", "checksum", "published"],
			releases.map((release) => [
				release.version,
				release.checksum,
				release.published_at ?? "—",
			]),
		);
		return;
	}

	throw new CliError(`Unknown apps action: ${action}`);
}

async function run(argv: string[]): Promise<void> {
	const args = parseArgs(argv);
	if (flagBool(args.flags, "version")) {
		console.log(VERSION);
		return;
	}
	if (flagBool(args.flags, "help") || args.positionals.length === 0) {
		console.log(HELP);
		return;
	}
	const command = args.positionals[0];
	switch (command) {
		case "login":
			await cmdLogin(args);
			return;
		case "logout": {
			const cleared = clearConfig();
			if (flagBool(args.flags, "json")) {
				json({ cleared, config: configPath() });
			} else {
				console.log(
					cleared ? "Logged out and removed local config." : "No config found.",
				);
			}
			return;
		}
		case "whoami":
			await cmdWhoami(args);
			return;
		case "plans":
			cmdPlans(args);
			return;
		case "upgrade":
			await cmdUpgrade(args);
			return;
		case "keys":
			await cmdKeys(args);
			return;
		case "inbox":
			await cmdInbox(args);
			return;
		case "mesh":
			await cmdMesh(args);
			return;
		case "subscriptions":
			await cmdSubscriptions(args);
			return;
		case "rails":
			await cmdRails(args);
			return;
		case "audit":
			await cmdAudit(args);
			return;
		case "apps":
			await cmdApps(args);
			return;
		default:
			throw new CliError(`Unknown command: ${command}\n\n${HELP}`);
	}
}

run(process.argv.slice(2)).catch((error: unknown) => {
	if (error instanceof NulrixApiError) {
		console.error(`Error (${error.status}): ${error.message}`);
		if (error.status === 429 && error.retryAfter !== null) {
			console.error(`Retry after ${error.retryAfter}s.`);
		}
		if (
			error.status === 429 &&
			error.rateLimit.limit !== null &&
			error.rateLimit.remaining !== null
		) {
			console.error(
				`Rate limit: ${error.rateLimit.remaining}/${error.rateLimit.limit} remaining.`,
			);
		}
		process.exitCode = 1;
		return;
	}
	if (error instanceof CliError || error instanceof Error) {
		console.error(`Error: ${error.message}`);
		process.exitCode = 1;
		return;
	}
	console.error("Error: unexpected failure.");
	process.exitCode = 1;
});
