export const ALL_SCOPES = [
	"auth:*",
	"inbox:read",
	"inbox:write",
	"wallet:pay",
	"wallet:manage",
	"mesh:read",
	"mesh:write",
] as const;

export type Scope = (typeof ALL_SCOPES)[number];

export function isScope(value: unknown): value is Scope {
	return (
		typeof value === "string" &&
		(ALL_SCOPES as readonly string[]).includes(value)
	);
}
