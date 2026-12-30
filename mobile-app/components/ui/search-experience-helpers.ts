export type SearchViewState = 'default' | 'typing' | 'results' | 'empty';

export interface PrefixHighlightParts {
  before: string;
  match: string;
  after: string;
}

const MAX_RECENT_SEARCHES = 8;

/**
 * Pure state machine implementing the 4 Task/ reference search states:
 * Default (Recent Search) -> Typing Mode (Prefix Autocomplete) -> Results -> Empty Result.
 */
export function resolveSearchViewState(params: {
  query: string;
  isSubmitted: boolean;
  resultCount: number;
  suggestionCount: number;
}): SearchViewState {
  const trimmed = params.query.trim();
  if (!trimmed) return 'default';
  if (!params.isSubmitted && params.suggestionCount > 0) return 'typing';
  if (params.resultCount > 0) return 'results';
  return 'empty';
}

/**
 * Splits a suggestion label into before / matched / after spans for bold prefix highlighting.
 */
export function splitPrefixHighlight(text: string, query: string): PrefixHighlightParts {
  const q = query.trim();
  if (!q) return { before: '', match: '', after: text };
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return { before: '', match: '', after: text };
  return {
    before: text.slice(0, idx),
    match: text.slice(idx, idx + q.length),
    after: text.slice(idx + q.length),
  };
}

/**
 * Deduplicates (case-insensitively) and prepends a search term, capped at 8 entries.
 */
export function addRecentSearch(existing: readonly string[], term: string): string[] {
  const trimmed = term.trim();
  if (!trimmed) return [...existing];
  const lower = trimmed.toLowerCase();
  const filtered = existing.filter((item) => item.trim().toLowerCase() !== lower);
  return [trimmed, ...filtered].slice(0, MAX_RECENT_SEARCHES);
}

/**
 * Removes a single recent search entry.
 */
export function removeRecentSearch(existing: readonly string[], term: string): string[] {
  const lower = term.trim().toLowerCase();
  return existing.filter((item) => item.trim().toLowerCase() !== lower);
}

/**
 * Builds a tenant-scoped AsyncStorage key so recent searches never leak across workspaces.
 */
export function buildScopedRecentSearchKey(scope: string, tenantId?: string | null): string {
  const safeScope = scope.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeTenant = (tenantId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `@masterhrms:recent_search:${safeTenant}:${safeScope}:v1`;
}
