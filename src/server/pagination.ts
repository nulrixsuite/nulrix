import { apiError } from "./api-auth";

export type Pagination = { limit: number; offset: number };

export function paginationParams(
	url: URL,
	{ defaultLimit = 50 }: { defaultLimit?: number } = {},
): Pagination | Response {
	const rawLimit = url.searchParams.get("limit");
	const limit = rawLimit === null ? defaultLimit : Number(rawLimit);
	if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
		return apiError("`limit` must be an integer from 1 to 100.", 400);
	}
	const rawOffset = url.searchParams.get("offset");
	const offset = rawOffset === null ? 0 : Number(rawOffset);
	if (!Number.isInteger(offset) || offset < 0 || offset > 100_000) {
		return apiError("`offset` must be an integer from 0 to 100000.", 400);
	}
	return { limit, offset };
}
