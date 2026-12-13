import { createMiddleware, createStart } from "@tanstack/react-start";

const securityHeaders = createMiddleware({ type: "request" }).server(
	async ({ next }) => {
		const result = await next();
		const { headers } = result.response;
		try {
			headers.set("x-content-type-options", "nosniff");
			headers.set("x-frame-options", "DENY");
			headers.set("referrer-policy", "strict-origin-when-cross-origin");
			headers.set(
				"permissions-policy",
				"camera=(), microphone=(), geolocation=()",
			);
		} catch {
			// Some upstream responses expose immutable headers; leave those.
		}
		return result;
	},
);

export const startInstance = createStart(() => ({
	requestMiddleware: [securityHeaders],
}));
