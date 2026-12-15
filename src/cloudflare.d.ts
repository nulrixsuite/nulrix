declare module "cloudflare:workers" {
	type RateLimiter = {
		limit(input: { key: string }): Promise<{ success: boolean }>;
	};
	export const env: {
		API_RATE_LIMITER_FREE?: RateLimiter;
		API_RATE_LIMITER_DEVELOPER?: RateLimiter;
		API_RATE_LIMITER_TEAM?: RateLimiter;
		[key: string]: unknown;
	};
}
