declare module "cloudflare:workers" {
	export const env: {
		API_RATE_LIMITER?: {
			limit(input: { key: string }): Promise<{ success: boolean }>;
		};
		[key: string]: unknown;
	};
}
