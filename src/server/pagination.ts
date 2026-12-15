import { apiError } from "./api-auth";

export type Pagination = { limit: number; offset: number };

export function paginationParams(
	url: URL,
	{
		defaultLimit = 50,
		maxLimit = 100,
	}: { defaultLimit?: number; maxLimit?: number } = {},
): Pagination | Response {
	const rawLimit = url.searchParams.get("limit");
	const limit = rawLimit === null ? defaultLimit : Number(rawLimit);
	if (!Number.isInteger(limit) || limit < 1 || limit > maxLimit) {
		return apiError(`\`limit\` must be an integer from 1 to ${maxLimit}.`, 400);
	}
	const rawOffset = url.searchParams.get("offset");
	const offset = rawOffset === null ? 0 : Number(rawOffset);
	if (!Number.isInteger(offset) || offset < 0 || offset > 100_000) {
		return apiError("`offset` must be an integer from 0 to 100000.", 400);
	}
	return { limit, offset };
}
