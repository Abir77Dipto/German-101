export function normalizeSearchKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Adds a search string to the front of a list while removing blank entries and
 * case/whitespace-insensitive duplicates.
 */
export function upsertUniqueSearch(existing: string[], rawValue: string): string[] {
  const cleaned = rawValue.trim().replace(/\s+/g, ' ');
  if (!cleaned) return existing;
  const key = normalizeSearchKey(cleaned);
  return [cleaned, ...existing.filter((item) => normalizeSearchKey(item) !== key)];
}

export function loadStringList(storageKey: string): string[] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string') continue;
      const cleaned = item.trim().replace(/\s+/g, ' ');
      if (!cleaned) continue;
      const key = normalizeSearchKey(cleaned);
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(cleaned);
    }
    return result;
  } catch {
    return [];
  }
}

export function saveStringList(storageKey: string, items: string[]): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}
