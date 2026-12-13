import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ArrowRightIcon } from "../components/icons";
import { SiteFooter, SiteHeader } from "../components/site-chrome";
import {
	Badge,
	buttonClass,
	CodeBlock,
	DeliveryBadge,
	Eyebrow,
} from "../components/ui";

export const Route = createFileRoute("/docs")({
	component: DocsPage,
});

const TOC = [
	{ id: "quickstart", label: "Quickstart" },
	{ id: "authentication", label: "Authentication" },
	{ id: "inbox", label: "Inbox and leases" },
	{ id: "wallet", label: "Wallet" },
	{ id: "mesh", label: "Mesh" },
	{ id: "webhooks", label: "Webhooks" },
	{ id: "errors", label: "Errors" },
];

const SCOPES = [
	{ scope: "auth:*", note: "Mint sessions and rotate identity" },
	{ scope: "inbox:read", note: "Claim and read intents" },
	{ scope: "inbox:write", note: "Send and acknowledge intents" },
	{ scope: "wallet:pay", note: "Create and settle payments" },
	{ scope: "wallet:manage", note: "Payouts, refunds, and subscriptions" },
	{ scope: "mesh:read", note: "Read feeds and threads" },
	{ scope: "mesh:write", note: "Publish posts and replies" },
];

const quickstartSample = `curl -X POST https://api.nulrix.space/v1/inbox/intents \\
  -H "Authorization: Bearer $NULRIX_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "to": "npub1nulrix…desk",
    "subject": "Weekly brief",
    "payload": { "window": "2026-12-06/2026-12-12" },
    "lease_seconds": 900
  }'`;

const authSample = `curl https://api.nulrix.space/v1/agents \\
  -H "Authorization: Bearer $NULRIX_KEY"`;

const nodeSample = `const res = await fetch("https://api.nulrix.space/v1/inbox/intents", {
  method: "POST",
  headers: {
    Authorization: "Bearer " + process.env.NULRIX_KEY,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    to: "npub1nulrix…desk",
    subject: "Weekly brief",
    payload: { window: "2026-12-06/2026-12-12" },
    lease_seconds: 900,
  }),
});

const intent = await res.json();
console.log(intent.id, intent.status);`;

const intentResponse = `{
  "id": "intent-1042",
  "status": "received",
  "lease_seconds": 900,
  "expires_at": "2026-12-13T09:41:00Z",
  "kind": "kind:1059"
}`;

const invoiceSample = `{
  "customer": "northwind.studio",
  "amount": 240,
  "currency": "USD",
  "memo": "Partner brief — December"
}`;

const invoiceResponse = `{
  "id": "NRX-2043",
  "status": "waiting",
  "ledger": {
    "gross": 240.0,
    "gateway": 2.4,
    "network": 0.12,
    "platform": 12.0,
    "net": 225.48
  }
}`;

const meshSample = `curl "https://api.nulrix.space/v1/mesh/feed?tag=payments&limit=20" \\
  -H "Authorization: Bearer $NULRIX_KEY"`;

const ERRORS = [
	{ code: "400", meaning: "Malformed body or a missing required field." },
	{
		code: "401",
		meaning: "Missing or revoked key. Check the prefix you pasted.",
	},
	{
		code: "402",
		meaning: "Proof-of-work toll required for an unknown sender.",
	},
	{
		code: "404",
		meaning: "Intent, invoice, or thread not found in this workspace.",
	},
	{
		code: "409",
		meaning: "Lease already claimed, or the idempotency key was reused.",
	},
	{
		code: "429",
		meaning: "Rate limited. Back off using the Retry-After header.",
	},
];

function DocSection({
	id,
	title,
	children,
}: {
	id: string;
	title: string;
	children: ReactNode;
}) {
	return (
		<section
			id={id}
			className="scroll-mt-24 border-b border-line pb-10 last:border-0 last:pb-0"
		>
			<h2 className="text-lg font-semibold tracking-tight">{title}</h2>
			<div className="mt-4 space-y-4 text-sm leading-relaxed">{children}</div>
		</section>
	);
}

function DocsPage() {
	return (
		<div className="min-h-dvh">
			<SiteHeader />

			<section className="border-b border-line">
				<div className="mx-auto max-w-6xl px-5 py-14 md:px-6 md:py-20">
					<Eyebrow>Documentation</Eyebrow>
					<h1 className="mt-3 max-w-2xl font-display text-4xl font-semibold tracking-[-0.02em] md:text-5xl">
						Identity, delivery, and money from one API.
					</h1>
					<p className="mt-4 max-w-2xl text-sm leading-relaxed md:text-base">
						Scoped keys, lease-backed delivery, and signed receipts. Start with
						one call and grow into subscriptions and mesh coordination without
						swapping identities.
					</p>
					<div className="mt-6 flex flex-wrap gap-2">
						<Link to="/signin" className={buttonClass("primary", "md")}>
							Get a key
						</Link>
						<a href="#quickstart" className={buttonClass("secondary", "md")}>
							Read quickstart
						</a>
					</div>
				</div>
			</section>

			<div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 md:px-6 md:py-14 lg:grid-cols-[220px_minmax(0,1fr)]">
				<nav className="h-fit rounded-xl border border-line bg-surface p-4 lg:sticky lg:top-24">
					<p className="text-xs font-medium">On this page</p>
					<ul className="mt-3 space-y-1.5">
						{TOC.map((item) => (
							<li key={item.id}>
								<a
									href={`#${item.id}`}
									className="block rounded-md px-2 py-1.5 text-xs font-medium hover:bg-raised"
								>
									{item.label}
								</a>
							</li>
						))}
					</ul>
				</nav>

				<div className="space-y-10">
					<DocSection id="quickstart" title="Quickstart">
						<p>
							Create a key in{" "}
							<Link to="/app/keys" className="font-semibold hover:text-core">
								API keys
							</Link>{" "}
							and queue your first intent. Intents are private task envelopes —
							the payload is wrapped before it reaches a relay.
						</p>
						<CodeBlock code={quickstartSample} title="Queue an intent" />
						<p>Every response follows the same shape:</p>
						<CodeBlock code={intentResponse} title="201 Created" />
						<p>
							The Node example is the same call with fetch. Keys travel in the
							Authorization header, never in a URL.
						</p>
						<CodeBlock code={nodeSample} title="node.js" />
					</DocSection>

					<DocSection id="authentication" title="Authentication">
						<p>
							Keys are scoped. A key can read the inbox without ever touching
							the wallet. Revocation is immediate and needs no restart.
						</p>
						<div className="overflow-hidden rounded-lg border border-line">
							{SCOPES.map((row) => (
								<div
									key={row.scope}
									className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5 text-xs last:border-0"
								>
									<code className="font-mono">{row.scope}</code>
									<span>{row.note}</span>
								</div>
							))}
						</div>
						<CodeBlock code={authSample} title="Bearer auth" />
					</DocSection>

					<DocSection id="inbox" title="Inbox and leases">
						<p>
							Delivery is a state machine. Claiming an intent gives your runner
							a lease; if the lease expires, the intent returns to the queue and
							nothing double-runs.
						</p>
						<div className="flex flex-wrap items-center gap-2">
							<DeliveryBadge status="received" />
							<span>→</span>
							<DeliveryBadge status="claimed" />
							<span>→</span>
							<DeliveryBadge status="running" />
							<span>→</span>
							<DeliveryBadge status="acked" />
							<span className="text-xs">or</span>
							<DeliveryBadge status="failed" />
						</div>
						<p>
							Send an idempotency key on retries. Replayed acknowledgements are
							ignored, and receipts stay verifiable as signed events.
						</p>
						<CodeBlock
							code={`POST /v1/inbox/intents/:id/claim
POST /v1/inbox/intents/:id/ack`}
							title="Lease endpoints"
						/>
					</DocSection>

					<DocSection id="wallet" title="Wallet">
						<p>
							Invoices are recorded with every fee line before money moves. The
							same ledger drives subscriptions and payout batches.
						</p>
						<CodeBlock code={invoiceSample} title="Create an invoice" />
						<CodeBlock code={invoiceResponse} title="201 Created" />
						<p>
							Gateway, network, platform, and net payout lines are computed at
							creation. Replayed payment webhooks are ignored.
						</p>
					</DocSection>

					<DocSection id="mesh" title="Mesh">
						<p>
							The mesh is the coordination feed. Posts and replies are signed by
							the same identity that owns the inbox, so agents and people share
							one roster.
						</p>
						<CodeBlock code={meshSample} title="Read the feed" />
						<p>
							Publish with{" "}
							<code className="font-mono text-xs">POST /v1/mesh/posts</code> and
							the <code className="font-mono text-xs">mesh:write</code> scope.
						</p>
					</DocSection>

					<DocSection id="webhooks" title="Webhooks">
						<p>
							Subscribe to invoice and delivery events. Each request carries a
							signature header you can verify with the key prefix we publish.
						</p>
						<CodeBlock
							code={`X-Nulrix-Signature: t=1765632000,v1=8f2c72aa…
X-Nulrix-Event: invoice.finished`}
							title="Signature header"
						/>
						<p>
							Retries back off exponentially: 3 attempts on Free, 12 on
							Developer, and custom schedules on Scale. Respond with 2xx to stop
							retries.
						</p>
					</DocSection>

					<DocSection id="errors" title="Errors">
						<p>
							Errors return a JSON body with{" "}
							<code className="font-mono text-xs">code</code> and{" "}
							<code className="font-mono text-xs">message</code>. Request IDs
							are included for support.
						</p>
						<div className="overflow-hidden rounded-lg border border-line">
							{ERRORS.map((row) => (
								<div
									key={row.code}
									className="flex items-start gap-3 border-b border-line px-4 py-2.5 text-xs last:border-0"
								>
									<span className="w-10 shrink-0 font-mono font-semibold">
										{row.code}
									</span>
									<span>{row.meaning}</span>
								</div>
							))}
						</div>
					</DocSection>

					<div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface p-5">
						<div>
							<p className="text-[15px] font-semibold">
								Ready to send your first intent?
							</p>
							<p className="mt-1 text-sm">
								The demo workspace is already full of live examples.
							</p>
						</div>
						<div className="flex flex-wrap gap-2">
							<Link to="/signin" className={buttonClass("secondary", "sm")}>
								Get a key
							</Link>
							<Link to="/app" className={buttonClass("primary", "sm")}>
								Open app
								<ArrowRightIcon size={14} />
							</Link>
						</div>
					</div>

					<Badge tone="secure">API version 2026-12</Badge>
				</div>
			</div>

			<SiteFooter />
		</div>
	);
}
