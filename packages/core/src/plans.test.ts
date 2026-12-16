import assert from "node:assert/strict";
import test from "node:test";
import {
	feePercentLabel,
	getPlan,
	isPlanId,
	PLAN_IDS,
	PLANS,
	planPriceLabel,
	splitRailAmount,
} from "./plans.js";

test("keeps plan limits aligned with the published tiers", () => {
	assert.deepEqual(PLAN_IDS, ["free", "developer", "team"]);
	assert.deepEqual(PLANS.free.limits, {
		requestsPerMinute: 120,
		apps: 3,
		seats: 1,
		auditRetentionDays: 7,
		auditExport: false,
		transactionFeeBps: 300,
	});
	assert.deepEqual(PLANS.developer.limits, {
		requestsPerMinute: 600,
		apps: 25,
		seats: 1,
		auditRetentionDays: 30,
		auditExport: true,
		transactionFeeBps: 150,
	});
	assert.deepEqual(PLANS.team.limits, {
		requestsPerMinute: 3000,
		apps: 100,
		seats: 10,
		auditRetentionDays: 90,
		auditExport: true,
		transactionFeeBps: 75,
	});
});

test("resolves plan identifiers with a safe free fallback", () => {
	assert.equal(isPlanId("free"), true);
	assert.equal(isPlanId("developer"), true);
	assert.equal(isPlanId("team"), true);
	assert.equal(isPlanId("enterprise"), false);
	assert.equal(isPlanId(null), false);
	assert.equal(getPlan("team").id, "team");
	assert.equal(getPlan("missing").id, "free");
	assert.equal(getPlan(undefined).id, "free");
});

test("formats prices and fee percentages", () => {
	assert.equal(planPriceLabel(PLANS.free), "$0");
	assert.equal(planPriceLabel(PLANS.developer), "$19");
	assert.equal(planPriceLabel(PLANS.team), "$79");
	assert.equal(feePercentLabel(0), "0%");
	assert.equal(feePercentLabel(75), "0.75%");
	assert.equal(feePercentLabel(150), "1.5%");
	assert.equal(feePercentLabel(300), "3%");
	assert.equal(feePercentLabel(10_000), "100%");
});

test("splits rail amounts deterministically in integer cents", () => {
	assert.deepEqual(splitRailAmount(10_000, 300), {
		feeCents: 300,
		netCents: 9700,
	});
	assert.deepEqual(splitRailAmount(10_000, 150), {
		feeCents: 150,
		netCents: 9850,
	});
	assert.deepEqual(splitRailAmount(10_000, 75), {
		feeCents: 75,
		netCents: 9925,
	});
	assert.deepEqual(splitRailAmount(1, 300), { feeCents: 1, netCents: 0 });
	assert.deepEqual(splitRailAmount(33, 300), { feeCents: 1, netCents: 32 });
	assert.deepEqual(splitRailAmount(10_000, 0), {
		feeCents: 0,
		netCents: 10_000,
	});
	assert.deepEqual(splitRailAmount(10_000, 20_000), {
		feeCents: 10_000,
		netCents: 0,
	});
});

test("rejects invalid rail amounts", () => {
	assert.throws(() => splitRailAmount(0, 300), RangeError);
	assert.throws(() => splitRailAmount(-5, 300), RangeError);
	assert.throws(() => splitRailAmount(1.5, 300), RangeError);
	assert.throws(() => splitRailAmount(Number.NaN, 300), RangeError);
});
