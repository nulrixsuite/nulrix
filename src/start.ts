import {
	createCsrfMiddleware,
	createMiddleware,
	createStart,
} from "@tanstack/react-start";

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

const csrf = createCsrfMiddleware({
	filter: (ctx) => ctx.handlerType === "serverFn",
	failureResponse: () =>
		new Response(JSON.stringify({ error: "Request origin not allowed." }), {
			status: 403,
			headers: { "content-type": "application/json" },
		}),
});

const requestLog = createMiddleware({ type: "request" }).server(
	async ({ request, pathname, handlerType, next }) => {
		if (handlerType !== "serverFn" && !pathname.startsWith("/api/")) {
			return next();
		}
		const started = performance.now();
		try {
			const result = await next();
			console.log(
				JSON.stringify({
					level: "info",
					msg: "request",
					method: request.method,
					path: pathname,
					status: result.response.status,
					ms: Math.round(performance.now() - started),
				}),
			);
			return result;
		} catch (error) {
			console.log(
				JSON.stringify({
					level: "error",
					msg: "request_failed",
					method: request.method,
					path: pathname,
					status: 500,
					ms: Math.round(performance.now() - started),
				}),
			);
			throw error;
		}
	},
);

export const startInstance = createStart(() => ({
	requestMiddleware: [requestLog, securityHeaders, csrf],
}));
