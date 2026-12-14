import { expect, test, type Page } from "@playwright/test";

const EMAIL = `e2e+${Date.now()}@example.com`;
const PASSWORD = "e2e-Password-123";
const NAME = "E2E Tester";

let apiKey = "";
let apiAgentId = "";
let apiPostId = "";
let apiInvoiceId = "";
let apiPayoutId = "";

const bearer = (key: string) => ({ authorization: `Bearer ${key}` });

function watchErrors(page: Page) {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
	page.on("console", (message) => {
		if (message.type() === "error") {
			errors.push(`console: ${message.text()}`);
		}
	});
	return errors;
}

async function waitForHydration(page: Page) {
	await page.waitForFunction(
		() => {
			for (const node of document.querySelectorAll("*")) {
				if (Object.keys(node).some((key) => key.startsWith("__reactProps$"))) {
					return true;
				}
			}
			return false;
		},
		null,
		{ timeout: 30_000 },
	);
}

async function signIn(page: Page) {
	await page.goto("/signin");
	await waitForHydration(page);
	await page.getByLabel("Email").fill(EMAIL);
	await page.getByLabel("Password").fill(PASSWORD);
	await page.getByRole("button", { name: "Sign in", exact: true }).click();
	await page.waitForURL("**/app", { timeout: 30_000 });
}

test.describe.serial("Nulrix end to end", () => {
	test("signup lands on the app and settings shows sessions", async ({
		page,
	}) => {
		const errors = watchErrors(page);

		await page.goto("/signup");
		await waitForHydration(page);
		await page.getByLabel("Name").fill(NAME);
		await page.getByLabel("Email").fill(EMAIL);
		await page.getByLabel("Password").fill(PASSWORD);
		await page.getByRole("button", { name: "Create account" }).click();
		await page.waitForURL("**/app", { timeout: 30_000 });

		await page.goto("/app/settings");
		await expect(page.getByText("Sessions", { exact: false }).first()).toBeVisible();
		await expect(page.getByText(/this device/i).first()).toBeVisible();
		await expect(page.getByText("Sign-in methods").first()).toBeVisible();

		expect(errors).toEqual([]);
	});

	test("keys UI creates a broad API key", async ({ page }) => {
		const errors = watchErrors(page);
		await signIn(page);
		await page.goto("/app/keys");
		await waitForHydration(page);

		await page.getByRole("button", { name: "Create key", exact: true }).click();
		const form = page.locator("form").filter({ hasText: "Key name" });
		await form.getByLabel("Key name").fill("E2E broad key");
		for (const scope of [
			"auth:*",
			"inbox:write",
			"wallet:pay",
			"wallet:manage",
			"mesh:read",
			"mesh:write",
		]) {
			await form.getByRole("button", { name: scope, exact: true }).click();
		}
		await form.getByRole("button", { name: "Create key", exact: true }).click();

		await expect(page.getByText("Key created")).toBeVisible();
		const codeTexts = await page.locator("code").allTextContents();
		const raw = codeTexts.find((text) => {
			const trimmed = text.trim();
			return trimmed.startsWith("nrx_live_") && trimmed.length > 40;
		});
		expect(raw, "full API key shown once").toBeTruthy();
		apiKey = (raw ?? "").trim();

		await page.getByRole("button", { name: "Done", exact: true }).click();
		await expect(page.getByText("E2E broad key").first()).toBeVisible();

		expect(errors).toEqual([]);
	});

	test("API auth, idempotent replay, and pagination", async ({ request }) => {
		const unauthorized = await request.get("/api/v1/me");
		expect(unauthorized.status()).toBe(401);

		const me = await request.get("/api/v1/me", { headers: bearer(apiKey) });
		expect(me.status()).toBe(200);
		const meBody = await me.json();
		expect(meBody.key.scopes).toEqual(
			expect.arrayContaining([
				"auth:*",
				"inbox:read",
				"inbox:write",
				"wallet:manage",
				"mesh:read",
				"mesh:write",
			]),
		);

		const payload = {
			to: "npub1e2e",
			subject: "Weekly brief",
			payload: "probe",
		};
		const idempotentHeaders = {
			...bearer(apiKey),
			"idempotency-key": "e2e-intent-1",
		};
		const first = await request.post("/api/v1/inbox/intents", {
			headers: idempotentHeaders,
			data: payload,
		});
		expect(first.status()).toBe(201);
		const firstBody = await first.json();

		const replay = await request.post("/api/v1/inbox/intents", {
			headers: idempotentHeaders,
			data: payload,
		});
		expect(replay.status()).toBe(201);
		expect(replay.headers()["idempotent-replayed"]).toBe("true");
		const replayBody = await replay.json();
		expect(replayBody.id).toBe(firstBody.id);

		for (const subject of ["Second", "Third"]) {
			const created = await request.post("/api/v1/inbox/intents", {
				headers: bearer(apiKey),
				data: { ...payload, subject },
			});
			expect(created.status()).toBe(201);
		}

		const page = await request.get("/api/v1/inbox/intents?limit=2&offset=1", {
			headers: bearer(apiKey),
		});
		expect(page.status()).toBe(200);
		const pageBody = await page.json();
		expect(pageBody.items).toHaveLength(2);

		const badLimit = await request.get("/api/v1/inbox/intents?limit=0", {
			headers: bearer(apiKey),
		});
		expect(badLimit.status()).toBe(400);
		const badOffset = await request.get("/api/v1/inbox/intents?offset=-1", {
			headers: bearer(apiKey),
		});
		expect(badOffset.status()).toBe(400);
	});

	test("scoped keys and revocation are enforced", async ({ request }) => {
		const created = await request.post("/api/v1/keys", {
			headers: bearer(apiKey),
			data: { name: "E2E read only", scopes: ["inbox:read"] },
		});
		expect(created.status()).toBe(201);
		const createdBody = await created.json();
		const readOnlyKey: string = createdBody.secret;
		const readOnlyId: string = createdBody.id;
		expect(readOnlyKey.startsWith("nrx_live_")).toBe(true);

		const read = await request.get("/api/v1/inbox/intents?limit=1", {
			headers: bearer(readOnlyKey),
		});
		expect(read.status()).toBe(200);

		const write = await request.post("/api/v1/inbox/intents", {
			headers: bearer(readOnlyKey),
			data: { to: "npub1e2e", subject: "Denied", payload: "nope" },
		});
		expect(write.status()).toBe(403);

		const revoke = await request.delete(`/api/v1/keys/${readOnlyId}`, {
			headers: bearer(apiKey),
		});
		expect(revoke.status()).toBe(204);

		const afterRevoke = await request.get("/api/v1/inbox/intents", {
			headers: bearer(readOnlyKey),
		});
		expect(afterRevoke.status()).toBe(401);

		const narrow = await request.post("/api/v1/keys", {
			headers: bearer(apiKey),
			data: {
				name: "E2E inbox writer",
				scopes: ["inbox:read", "inbox:write"],
			},
		});
		expect(narrow.status()).toBe(201);
		const narrowBody = await narrow.json();
		expect(narrowBody.secret.startsWith("nrx_live_")).toBe(true);
		expect(narrowBody.id).toBeTruthy();
	});

	test("agents API enforces scopes and escalation", async ({ request }) => {
		// Reuse the last narrow key through a fresh one so this test is self-contained.
		const narrow = await request.post("/api/v1/keys", {
			headers: bearer(apiKey),
			data: {
				name: "E2E agent operator",
				scopes: ["inbox:read", "inbox:write"],
			},
		});
		expect(narrow.status()).toBe(201);
		const narrowKey: string = (await narrow.json()).secret;

		const created = await request.post("/api/v1/agents", {
			headers: bearer(apiKey),
			data: {
				name: "E2E Runner",
				npub: "npub1e2erunner",
				description: "Claims intents for the test suite.",
				scopes: ["inbox:read", "inbox:write"],
			},
		});
		expect(created.status()).toBe(201);
		const agent = await created.json();
		apiAgentId = agent.id;
		expect(agent.status).toBe("active");

		const escalate = await request.patch(`/api/v1/agents/${apiAgentId}`, {
			headers: bearer(narrowKey),
			data: { scopes: ["inbox:read", "inbox:write", "wallet:manage"] },
		});
		expect(escalate.status()).toBe(403);

		const pause = await request.patch(`/api/v1/agents/${apiAgentId}`, {
			headers: bearer(apiKey),
			data: { status: "paused" },
		});
		expect(pause.status()).toBe(200);
		expect((await pause.json()).status).toBe("paused");

		const detail = await request.get(`/api/v1/agents/${apiAgentId}`, {
			headers: bearer(apiKey),
		});
		expect(detail.status()).toBe(200);
		expect((await detail.json()).status).toBe("paused");

		const list = await request.get("/api/v1/agents?limit=1", {
			headers: bearer(apiKey),
		});
		expect(list.status()).toBe(200);
		const listBody = await list.json();
		expect(listBody.items).toHaveLength(1);
	});

	test("mesh API posts, replies, and reads threads", async ({ request }) => {
		const created = await request.post("/api/v1/mesh/posts", {
			headers: bearer(apiKey),
			data: { content: "E2E mesh post" },
		});
		expect(created.status()).toBe(201);
		const post = await created.json();
		apiPostId = post.id;

		const reply = await request.post(`/api/v1/mesh/posts/${apiPostId}/replies`, {
			headers: bearer(apiKey),
			data: { content: "E2E reply" },
		});
		expect(reply.status()).toBe(201);

		const detail = await request.get(`/api/v1/mesh/posts/${apiPostId}`, {
			headers: bearer(apiKey),
		});
		expect(detail.status()).toBe(200);
		const detailBody = await detail.json();
		expect(detailBody.content).toBe("E2E mesh post");
		expect(detailBody.replies).toHaveLength(1);
		expect(detailBody.replies[0].content).toBe("E2E reply");

		const list = await request.get("/api/v1/mesh/posts?limit=1", {
			headers: bearer(apiKey),
		});
		expect(list.status()).toBe(200);
		const listBody = await list.json();
		expect(listBody.items).toHaveLength(1);
		expect(listBody.items[0].id).toBe(apiPostId);

		const empty = await request.post("/api/v1/mesh/posts", {
			headers: bearer(apiKey),
			data: { content: "   " },
		});
		expect(empty.status()).toBe(400);
	});

	test("wallet API invoices, payouts, and subscriptions", async ({
		request,
	}) => {
		const invoice = await request.post("/api/v1/wallet/invoices", {
			headers: bearer(apiKey),
			data: { customer: "northwind.studio", amount: 120, memo: "E2E retainer" },
		});
		expect(invoice.status()).toBe(201);
		const invoiceBody = await invoice.json();
		apiInvoiceId = invoiceBody.id;
		expect(invoiceBody.amount).toBe(120);

		const finished = await request.patch(
			`/api/v1/wallet/invoices/${apiInvoiceId}`,
			{ headers: bearer(apiKey), data: { status: "finished" } },
		);
		expect(finished.status()).toBe(200);
		expect((await finished.json()).status).toBe("finished");

		const payout = await request.post("/api/v1/wallet/payouts", {
			headers: bearer(apiKey),
			data: { amount: 40, destination: "npub1e2ewallet" },
		});
		expect(payout.status()).toBe(201);
		const payoutBody = await payout.json();
		apiPayoutId = payoutBody.id;
		expect(payoutBody.amount).toBe(40);

		const detail = await request.get(
			`/api/v1/wallet/payouts/${apiPayoutId}`,
			{ headers: bearer(apiKey) },
		);
		expect(detail.status()).toBe(200);
		expect((await detail.json()).amount).toBe(40);

		const overBalance = await request.post("/api/v1/wallet/payouts", {
			headers: bearer(apiKey),
			data: { amount: 500, destination: "npub1e2ewallet" },
		});
		expect(overBalance.status()).toBe(409);

		const subscriptions = await request.get("/api/v1/subscriptions", {
			headers: bearer(apiKey),
		});
		expect(subscriptions.status()).toBe(200);
		expect((await subscriptions.json()).items).toEqual([]);
	});

	test("activity, body cap, CORS, and idempotency validation", async ({
		request,
	}) => {
		const activity = await request.get("/api/v1/activity?limit=5", {
			headers: bearer(apiKey),
		});
		expect(activity.status()).toBe(200);
		const activityBody = await activity.json();
		expect(activityBody.items.length).toBeGreaterThan(0);

		const tooLarge = await request.post("/api/v1/inbox/intents", {
			headers: bearer(apiKey),
			data: { to: "npub1e2e", payload: "x".repeat(40_000) },
		});
		expect(tooLarge.status()).toBe(413);

		const preflight = await request.fetch("/api/v1/inbox/intents", {
			method: "OPTIONS",
			headers: {
				origin: "https://example.com",
				"access-control-request-method": "POST",
				"access-control-request-headers": "authorization, idempotency-key",
			},
		});
		expect(preflight.status()).toBe(204);
		expect(preflight.headers()["access-control-allow-origin"]).toBe("*");
		expect(preflight.headers()["access-control-allow-headers"]).toContain(
			"Idempotency-Key",
		);

		const longKey = await request.post("/api/v1/inbox/intents", {
			headers: { ...bearer(apiKey), "idempotency-key": "k".repeat(300) },
			data: { to: "npub1e2e", subject: "Long key" },
		});
		expect(longKey.status()).toBe(400);

		const badJson = await request.post("/api/v1/inbox/intents", {
			headers: { ...bearer(apiKey), "content-type": "application/json" },
			data: "not-json",
		});
		expect(badJson.status()).toBe(400);
	});

	test("agents UI registers an agent", async ({ page }) => {
		const errors = watchErrors(page);
		await signIn(page);
		await page.goto("/app/agents");
		await waitForHydration(page);

		await page
			.getByRole("button", { name: "Register agent", exact: true })
			.first()
			.click();
		const form = page.locator("form").filter({ hasText: "Agent name" });
		await form.getByLabel("Agent name").fill("UI Agent");
		await form.getByLabel("Agent npub").fill("npub1uibrowseragent");
		await form
			.getByLabel("What it does")
			.fill("Registered from the Playwright browser run.");
		await form
			.getByRole("button", { name: "Register agent", exact: true })
			.click();

		await expect(page.getByText(/UI Agent registered/)).toBeVisible();
		expect(errors).toEqual([]);
	});

	test("mesh UI publishes a post", async ({ page }) => {
		const errors = watchErrors(page);
		await signIn(page);
		await page.goto("/app/mesh");
		await waitForHydration(page);

		await page
			.getByLabel("Write a post")
			.fill("Hello from the E2E browser");
		await page.getByRole("button", { name: "Post", exact: true }).click();
		await expect(
			page.getByText("Hello from the E2E browser").first(),
		).toBeVisible();
		expect(errors).toEqual([]);
	});

	test("wallet UI creates an invoice and requests a payout", async ({
		page,
	}) => {
		const errors = watchErrors(page);
		await signIn(page);
		await page.goto("/app/wallet");
		await waitForHydration(page);

		await page.getByRole("button", { name: "New invoice", exact: true }).click();
		const invoiceForm = page.locator("form").filter({ hasText: "Customer handle" });
		await invoiceForm.getByLabel("Customer handle").fill("UI Customer");
		await invoiceForm.getByLabel("Amount (USD)").fill("60");
		await invoiceForm.getByLabel("Memo").fill("Browser invoice");
		await invoiceForm
			.getByRole("button", { name: "Create invoice", exact: true })
			.click();
		await expect(page.getByText(/created for UI Customer/)).toBeVisible();

		await page
			.getByRole("button", { name: "Request payout", exact: true })
			.click();
		const payoutForm = page.locator("form").filter({ hasText: "Destination" });
		await payoutForm.getByLabel("Amount (USD)").fill("10");
		await payoutForm.getByLabel("Destination").fill("npub1uipayout");
		await payoutForm
			.getByRole("button", { name: "Request payout", exact: true })
			.click();
		await expect(page.getByText(/Payout of \$10\.00 recorded/)).toBeVisible();
		expect(errors).toEqual([]);
	});
});
