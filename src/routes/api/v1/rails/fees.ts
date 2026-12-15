import { feePercentLabel, PLAN_IDS, PLANS } from "@nulrix/core";
import { createFileRoute } from "@tanstack/react-router";
import { authenticate, json } from "../../../../server/api-auth";

export const Route = createFileRoute("/api/v1/rails/fees")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const caller = await authenticate(request);
				if (caller instanceof Response) return caller;
				const feeBps = caller.plan.limits.transactionFeeBps;
				return json({
					plan: { id: caller.plan.id, name: caller.plan.name },
					fee_bps: feeBps,
					fee_percent: feePercentLabel(feeBps),
					schedule: PLAN_IDS.map((id) => {
						const plan = PLANS[id];
						const planBps = plan.limits.transactionFeeBps;
						return {
							id,
							name: plan.name,
							fee_bps: planBps,
							fee_percent: feePercentLabel(planBps),
						};
					}),
				});
			},
		},
	},
});
