# @nulrix/sdk

Typed JavaScript/TypeScript client for the Nulrix API.

```ts
import { NulrixClient } from "@nulrix/sdk";

const nulrix = new NulrixClient({
  baseUrl: "https://app.nulrix.workers.dev",
  apiKey: process.env.NULRIX_KEY,
});

const me = await nulrix.me();
const intent = await nulrix.createIntent({
  to: me.npub,
  subject: "Weekly brief",
  payload: "probe",
});
const fees = await nulrix.getRailFees();
const rail = await nulrix.createRailTransaction({
  destination: "nrx1…",
  amount: 25,
  memo: "Agent task",
});
```

Covers keys, agents, inbox intents, mesh posts, wallet invoices/payouts,
transaction rails, subscription checkout, audit logs, and the app registry.
