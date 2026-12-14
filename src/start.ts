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

const CORS_HEADERS: Record<string, string> = {
	"access-control-allow-origin": "*",
	"access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
	"access-control-allow-headers":
		"Authorization, Content-Type, Idempotency-Key",
	"access-control-expose-headers":
		"ratelimit-limit, ratelimit-remaining, ratelimit-reset, retry-after, idempotent-replayed",
	"access-control-max-age": "86400",
};

const apiCors = createMiddleware({ type: "request" }).server(
	async ({ request, pathname, next }) => {
		if (!pathname.startsWith("/api/v1/")) {
			return next();
		}
		if (request.method === "OPTIONS") {
			return new Response(null, { status: 204, headers: CORS_HEADERS });
		}
		const result = await next();
		for (const [name, value] of Object.entries(CORS_HEADERS)) {
			result.response.headers.set(name, value);
		}
		return result;
	},
);

const MAX_API_BODY_BYTES = 32 * 1024;

const apiBodyLimit = createMiddleware({ type: "request" }).server(
	async ({ request, pathname, next }) => {
		if (!pathname.startsWith("/api/v1/")) return next();
		if (
			request.method === "GET" ||
			request.method === "HEAD" ||
			request.method === "OPTIONS"
		) {
			return next();
		}
		const length = Number(request.headers.get("content-length"));
		if (length > MAX_API_BODY_BYTES) {
			return new Response(
				JSON.stringify({ error: "Body must be 32 KB or smaller." }),
				{
					status: 413,
					headers: {
						"content-type": "application/json; charset=utf-8",
						"cache-control": "no-store",
					},
				},
			);
		}
		return next();
	},
);

export const startInstance = createStart(() => ({
	requestMiddleware: [requestLog, apiCors, apiBodyLimit, securityHeaders, csrf],
}));
