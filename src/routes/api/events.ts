import { createFileRoute } from "@tanstack/react-router";
import { and, asc, desc, eq, gt, lt } from "drizzle-orm";
import { apiError } from "../../server/api-auth";
import { getAuth } from "../../server/auth";
import { db } from "../../server/db";
import { workspaceEvent } from "../../server/schema";

const POLL_MS = 4_000;
const STREAM_MS = 100_000;
const RETENTION_MS = 7 * 24 * 60 * 60 * 1_000;
const REPLAY_LIMIT = 25;

function sleep(ms: number) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

export const Route = createFileRoute("/api/events")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const session = await getAuth().api.getSession({
					headers: request.headers,
				});
				if (!session) return apiError("Not signed in.", 401);
				const userId = session.user.id;

				const url = new URL(request.url);
				const lastEventId =
					request.headers.get("last-event-id") ?? url.searchParams.get("after");
				let cursor = Number.NaN;
				if (lastEventId !== null && lastEventId.trim() !== "") {
					cursor = Number(lastEventId);
				}
				if (!Number.isInteger(cursor) || cursor < 0) {
					const recent = await db
						.select({ seq: workspaceEvent.seq })
						.from(workspaceEvent)
						.where(eq(workspaceEvent.userId, userId))
						.orderBy(desc(workspaceEvent.seq))
						.limit(REPLAY_LIMIT);
					const oldest = recent.at(-1);
					cursor = oldest ? Math.max(0, oldest.seq - 1) : 0;
				}

				let closed = false;
				let heartbeat: ReturnType<typeof setInterval> | undefined;
				const encoder = new TextEncoder();

				const stream = new ReadableStream<Uint8Array>({
					async start(controller) {
						const send = (chunk: string) => {
							if (closed) return;
							try {
								controller.enqueue(encoder.encode(chunk));
							} catch {
								closed = true;
							}
						};
						const stop = () => {
							if (closed) return;
							closed = true;
							if (heartbeat) clearInterval(heartbeat);
							try {
								controller.close();
							} catch {
								// Already closed by the runtime.
							}
						};

						request.signal.addEventListener("abort", stop);
						send("retry: 5000\n: connected\n\n");

						try {
							await db
								.delete(workspaceEvent)
								.where(
									and(
										eq(workspaceEvent.userId, userId),
										lt(
											workspaceEvent.createdAt,
											new Date(Date.now() - RETENTION_MS),
										),
									),
								);
						} catch {
							// Retention cleanup is best effort.
						}

						heartbeat = setInterval(() => send(": ping\n\n"), 15_000);
						const deadline = Date.now() + STREAM_MS;

						while (!closed && Date.now() < deadline) {
							let rows: (typeof workspaceEvent.$inferSelect)[];
							try {
								rows = await db
									.select()
									.from(workspaceEvent)
									.where(
										and(
											eq(workspaceEvent.userId, userId),
											gt(workspaceEvent.seq, cursor),
										),
									)
									.orderBy(asc(workspaceEvent.seq))
									.limit(REPLAY_LIMIT);
							} catch (error) {
								console.error(
									JSON.stringify({
										level: "error",
										msg: "events_poll_failed",
										error:
											error instanceof Error ? error.message : String(error),
									}),
								);
								await sleep(POLL_MS);
								continue;
							}
							for (const row of rows) {
								cursor = row.seq;
								let payload: unknown = {};
								try {
									payload = JSON.parse(row.payload);
								} catch {
									// Keep the event even if the payload is malformed.
								}
								send(
									`id: ${row.seq}\ndata: ${JSON.stringify({
										type: row.type,
										target: row.target,
										payload,
										at: row.createdAt?.toISOString() ?? null,
									})}\n\n`,
								);
							}
							await sleep(rows.length > 0 ? 250 : POLL_MS);
						}
						stop();
					},
					cancel() {
						closed = true;
						if (heartbeat) clearInterval(heartbeat);
					},
				});

				return new Response(stream, {
					headers: {
						"content-type": "text/event-stream; charset=utf-8",
						"cache-control": "no-store, no-transform",
						"x-accel-buffering": "no",
					},
				});
			},
		},
	},
});
