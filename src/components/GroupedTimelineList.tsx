import { useMemo, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { groupItemsByTimeline } from '../utils/dateGrouping';

interface GroupedTimelineListProps<T extends { createdAt: string }> {
  items: T[];
  renderItems: (monthItems: T[], monthKey: string) => ReactNode;
  forceExpandAll?: boolean;
  compact?: boolean;
  emptyMessage?: string;
}

export function GroupedTimelineList<T extends { createdAt: string }>({
  items,
  renderItems,
  forceExpandAll = false,
  compact = false,
  emptyMessage = 'Nothing saved yet.',
}: GroupedTimelineListProps<T>) {
  const { years, hasMultipleYears } = useMemo(() => groupItemsByTimeline(items), [items]);

  // User toggle overrides: undefined falls back to opening only the newest year/month by default
  const [openYears, setOpenYears] = useState<Record<string, boolean>>({});
  const [openMonths, setOpenMonths] = useState<Record<string, boolean>>({});

  if (items.length === 0) {
    return (
      <p className={`${compact ? 'py-6 text-xs' : 'py-10 text-sm'} text-center text-[#71717A]`}>
        {emptyMessage}
      </p>
    );
  }

  const newestYearKey = years[0]?.key;
  const newestMonthKey = years[0]?.months[0]?.key;

  const isYearOpen = (yearKey: string) => {
    if (forceExpandAll) return true;
    return openYears[yearKey] ?? yearKey === newestYearKey;
  };

  const isMonthOpen = (monthKey: string) => {
    if (forceExpandAll) return true;
    return openMonths[monthKey] ?? monthKey === newestMonthKey;
  };

  const toggleYear = (yearKey: string) => {
    setOpenYears((prev) => ({
      ...prev,
      [yearKey]: !isYearOpen(yearKey),
    }));
  };

  const toggleMonth = (monthKey: string) => {
    setOpenMonths((prev) => ({
      ...prev,
      [monthKey]: !isMonthOpen(monthKey),
    }));
  };

  const renderMonthBlock = (
    month: (typeof years)[number]['months'][number],
    nested: boolean
  ) => {
    const expanded = isMonthOpen(month.key);
    return (
      <div
        key={month.key}
        className={
          compact
            ? 'border-b border-[#EAE7DF] last:border-b-0'
            : nested
              ? 'border-b border-[#F1EFE9] last:border-b-0'
              : 'border-b border-[#EAE7DF] last:border-b-0'
        }
      >
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => toggleMonth(month.key)}
          className={`flex w-full items-center justify-between gap-2 text-left transition-colors hover:bg-[#F7F5F0] ${
            compact
              ? 'px-2 py-2 text-xs'
              : nested
                ? 'px-3 py-2.5 pl-6 text-sm'
                : 'px-2 py-3 text-sm'
          }`}
        >
          <span className="flex min-w-0 items-center gap-2 font-medium text-[#27272A]">
            <ChevronRight
              className={`h-3.5 w-3.5 shrink-0 text-[#71717A] transition-transform duration-150 ${
                expanded ? 'rotate-90 text-[#1D4ED8]' : ''
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{month.label}</span>
          </span>
          <span className="shrink-0 font-mono text-xs tabular-nums text-[#71717A]">
            {month.items.length}
          </span>
        </button>

        {expanded && (
          <div className={compact ? 'pb-1' : nested ? 'pl-5 pb-2' : 'pb-2'}>
            {renderItems(month.items, month.key)}
          </div>
        )}
      </div>
    );
  };

  if (!hasMultipleYears) {
    return (
      <div className="divide-y divide-transparent">
        {years[0].months.map((month) => renderMonthBlock(month, false))}
      </div>
    );
  }

  return (
    <div className="divide-y divide-[#E4E0D6]">
      {years.map((yearGroup) => {
        const yearExpanded = isYearOpen(yearGroup.key);
        return (
          <div key={yearGroup.key}>
            <button
              type="button"
              aria-expanded={yearExpanded}
              onClick={() => toggleYear(yearGroup.key)}
              className={`flex w-full items-center justify-between gap-2 text-left transition-colors hover:bg-[#F3F0E8] ${
                compact ? 'px-2 py-2.5 text-xs' : 'px-2 py-3.5 text-sm'
              }`}
            >
              <span className="flex items-center gap-2">
                <ChevronRight
                  className={`h-4 w-4 shrink-0 text-[#52525B] transition-transform duration-150 ${
                    yearExpanded ? 'rotate-90 text-[#1D4ED8]' : ''
                  }`}
                  aria-hidden="true"
                />
                <span className={`font-display font-semibold text-[#18181B] ${compact ? 'text-sm' : 'text-lg'}`}>
                  {yearGroup.year}
                </span>
              </span>
              <span className="font-mono text-xs tabular-nums text-[#71717A]">
                {yearGroup.totalCount} {yearGroup.totalCount === 1 ? 'item' : 'items'}
              </span>
            </button>

            {yearExpanded && (
              <div className={compact ? 'pb-1' : 'pb-1.5'}>
                {yearGroup.months.map((month) => renderMonthBlock(month, true))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
