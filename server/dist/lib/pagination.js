"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_BOUNDED_LIMIT = exports.DEFAULT_UNPAGINATED_SAFE_CAP = void 0;
exports.parsePaginationParams = parsePaginationParams;
exports.parseBoundedListParams = parseBoundedListParams;
exports.resolveSafeTake = resolveSafeTake;
exports.resolveSafeSkip = resolveSafeSkip;
exports.formatPaginatedResponse = formatPaginatedResponse;
exports.parsePagination = parsePagination;
exports.paginate = paginate;
/**
 * Parses Universal Query Contract parameters (Stocky Rule 0):
 * - page: 1-indexed page number
 * - limit: Records per page (default 25, max 150)
 * - SortField / sortField / sortBy: Target sorting column
 * - SortType / sortType / order: 'asc' or 'desc'
 * - search / q: Global text search query
 */
function parsePaginationParams(req, defaultSortField = "createdAt", defaultLimit = 25) {
    const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
    const limitParam = req.query.limit;
    const isPaginated = req.query.page !== undefined ||
        limitParam !== undefined ||
        req.query.paginate === "true";
    const limit = Math.min(100, Math.max(1, parseInt(String(limitParam || defaultLimit), 10) || defaultLimit));
    const skip = (page - 1) * limit;
    const rawSortField = String(req.query.SortField || req.query.sortField || req.query.sortBy || defaultSortField);
    const sortField = /^[a-zA-Z0-9_]+$/.test(rawSortField) ? rawSortField : defaultSortField;
    const rawSortType = String(req.query.SortType || req.query.sortType || req.query.order || "desc").toLowerCase();
    const sortType = rawSortType === "asc" ? "asc" : "desc";
    const search = String(req.query.search || req.query.q || "").trim();
    return {
        page,
        limit,
        skip,
        sortField,
        sortType,
        search,
        isPaginated,
    };
}
exports.DEFAULT_UNPAGINATED_SAFE_CAP = 200;
exports.MAX_BOUNDED_LIMIT = 500;
/**
 * Backward-compatible bounded list helper built directly on parsePaginationParams:
 * - When client passes ?page, ?limit, or ?paginate=true -> uses exact page/skip/limit (strictly capped at maxLimit, default 100 via parsePaginationParams).
 * - When legacy callers omit pagination query params -> applies a safe bounded take cap (default 200, max 500) with skip=0 so existing dropdowns/tables are not truncated at 25 while preventing unbounded full-table OOM scans.
 */
function parseBoundedListParams(req, options = {}) {
    const base = parsePaginationParams(req, options.defaultSortField ?? "createdAt", options.defaultLimit ?? 25);
    const maxCap = Math.min(Math.max(1, options.maxLimit ?? exports.MAX_BOUNDED_LIMIT), exports.MAX_BOUNDED_LIMIT);
    const fallbackCap = Math.min(Math.max(1, options.unpaginatedCap ?? exports.DEFAULT_UNPAGINATED_SAFE_CAP), maxCap);
    const take = base.isPaginated ? Math.min(base.limit, maxCap) : fallbackCap;
    const skip = base.isPaginated ? base.skip : 0;
    return {
        ...base,
        skip,
        take,
    };
}
/**
 * Resolves a safe bounded `take` limit from an Express request reusing the canonical
 * pagination bounds (clamps invalid/negative/NaN to defaultTake, strictly caps at maxTake <= 500).
 */
function resolveSafeTake(req, defaultTake = exports.DEFAULT_UNPAGINATED_SAFE_CAP, maxTake = exports.MAX_BOUNDED_LIMIT) {
    const safeMax = Math.min(Math.max(1, maxTake), exports.MAX_BOUNDED_LIMIT);
    const safeDefault = Math.min(Math.max(1, defaultTake), safeMax);
    const raw = req?.query?.limit ?? req?.query?.take ?? req?.query?.pageSize;
    if (raw === undefined || raw === null || String(raw).trim() === "") {
        return safeDefault;
    }
    const parsed = Number.parseInt(String(raw), 10);
    if (!Number.isFinite(parsed) || parsed < 1) {
        return safeDefault;
    }
    return Math.min(parsed, safeMax);
}
/**
 * Resolves a safe non-negative `skip` offset from `?page=` using the effective bounded `take`.
 */
function resolveSafeSkip(req, effectiveTake = exports.DEFAULT_UNPAGINATED_SAFE_CAP) {
    const rawPage = req?.query?.page;
    if (rawPage === undefined || rawPage === null || String(rawPage).trim() === "") {
        return 0;
    }
    const page = Math.max(1, Number.parseInt(String(rawPage), 10) || 1);
    const safeTake = Math.min(Math.max(1, effectiveTake), exports.MAX_BOUNDED_LIMIT);
    return (page - 1) * safeTake;
}
/**
 * Universal Paginated Response Envelope
 */
function formatPaginatedResponse(data, total, params) {
    return {
        data,
        total,
        page: params.page,
        limit: params.limit,
        totalPages: Math.ceil(total / params.limit) || 1,
        hasMore: params.page * params.limit < total,
    };
}
/**
 * SaaS Contract Pagination Parser
 * - Cap limit strictly at 100
 * - Whitelist sortField against allowedSort array (prevent arbitrary injections)
 * - Do not manually inject tenantId (Prisma proxy/where handles tenant scoping)
 */
function parsePagination(q, allowedSort, defaultSort = "createdAt") {
    const page = Math.max(1, parseInt(q?.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(q?.limit, 10) || 25));
    const sortField = Array.isArray(allowedSort) && allowedSort.includes(q?.sort) ? q.sort : defaultSort;
    const order = q?.order === "asc" ? "asc" : "desc";
    return {
        page,
        limit,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortField]: order },
        search: typeof q?.search === "string" ? q.search.trim() : "",
    };
}
/**
 * SaaS Contract Generic Paginator
 * Returns standardized contract { items, total, page, limit }
 */
async function paginate(delegate, options = {}, p) {
    const [items, total] = await Promise.all([
        delegate.findMany({
            where: options.where,
            include: options.include,
            select: options.select,
            skip: p.skip,
            take: p.take,
            orderBy: p.orderBy,
        }),
        delegate.count({ where: options.where }),
    ]);
    return { items: items, total, page: p.page, limit: p.limit };
}
