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
```

Covers keys, agents, inbox intents, mesh posts, wallet invoices/payouts,
subscription checkout, audit logs, and the app registry.
