export interface MonthGroup<T> {
  key: string; // e.g. '2026-12'
  year: number;
  monthIndex: number;
  label: string; // e.g. 'December 2026' or 'December' when nested under year
  shortMonth: string; // e.g. 'December'
  items: T[];
}

export interface YearGroup<T> {
  year: number;
  key: string; // e.g. '2026'
  totalCount: number;
  months: MonthGroup<T>[];
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * Parses an ISO date string into epoch milliseconds.
 * Returns 0 for missing/invalid timestamps so corrupt entries sort to the end
 * instead of jumping to the top of the current month.
 */
export function parseTimestampMs(iso?: string): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

export function compareCreatedDesc<T extends { createdAt: string }>(a: T, b: T): number {
  return parseTimestampMs(b.createdAt) - parseTimestampMs(a.createdAt);
}

export function sortByCreatedDesc<T extends { createdAt: string }>(items: T[]): T[] {
  return [...items].sort(compareCreatedDesc);
}

export function groupItemsByTimeline<T extends { createdAt: string }>(
  items: T[]
): {
  years: YearGroup<T>[];
  hasMultipleYears: boolean;
} {
  const yearMap = new Map<number, Map<number, T[]>>();

  for (const item of items) {
    const ms = parseTimestampMs(item.createdAt);
    const dt = new Date(ms);
    const year = dt.getFullYear();
    const month = dt.getMonth();

    let months = yearMap.get(year);
    if (!months) {
      months = new Map<number, T[]>();
      yearMap.set(year, months);
    }

    let bucket = months.get(month);
    if (!bucket) {
      bucket = [];
      months.set(month, bucket);
    }

    bucket.push(item);
  }

  const sortedYears = Array.from(yearMap.keys()).sort((a, b) => b - a);
  const hasMultipleYears = sortedYears.length > 1;

  const years: YearGroup<T>[] = sortedYears.map((year) => {
    const monthsMap = yearMap.get(year)!;
    const sortedMonths = Array.from(monthsMap.keys()).sort((a, b) => b - a);

    const months: MonthGroup<T>[] = sortedMonths.map((monthIndex) => {
      const bucket = monthsMap.get(monthIndex)!;
      // Strictly newest to oldest inside every month (numeric epoch comparison)
      bucket.sort(compareCreatedDesc);
      const shortMonth = MONTH_NAMES[monthIndex];
      return {
        key: `${year}-${String(monthIndex + 1).padStart(2, '0')}`,
        year,
        monthIndex,
        shortMonth,
        label: hasMultipleYears ? shortMonth : `${shortMonth} ${year}`,
        items: bucket,
      };
    });

    const totalCount = months.reduce((sum, m) => sum + m.items.length, 0);
    return {
      year,
      key: String(year),
      totalCount,
      months,
    };
  });

  return { years, hasMultipleYears };
}
