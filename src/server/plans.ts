import {
	getPlan,
	isPlanId,
	type PlanDefinition,
	type PlanId,
} from "@nulrix/core";
import { and, desc, eq } from "drizzle-orm";
import { db } from "./db";
import { subscription } from "./schema";

export async function planIdForUser(userId: string): Promise<PlanId> {
	const rows = await db
		.select({ plan: subscription.plan })
		.from(subscription)
		.where(
			and(eq(subscription.userId, userId), eq(subscription.status, "active")),
		)
		.orderBy(desc(subscription.createdAt));
	// Pick the highest active paid plan if historical rows are still marked active.
	let best: PlanId = "free";
	for (const row of rows) {
		if (!isPlanId(row.plan)) continue;
		if (getPlan(row.plan).priceCents > getPlan(best).priceCents) {
			best = row.plan;
		}
	}
	return best;
}

export async function getPlanForUser(userId: string): Promise<PlanDefinition> {
	return getPlan(await planIdForUser(userId));
}
