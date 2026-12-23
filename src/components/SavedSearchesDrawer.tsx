import { useState } from 'react';
import { ChevronRight } from 'lucide-react';

interface SavedSearchesDrawerProps {
  items: string[];
  onSelect: (term: string) => void;
  onClear: () => void;
  disabled?: boolean;
  monospace?: boolean;
}

export function SavedSearchesDrawer({
  items,
  onSelect,
  onClear,
  disabled = false,
  monospace = false,
}: SavedSearchesDrawerProps) {
  const [open, setOpen] = useState(false);

  if (items.length === 0) return null;

  return (
    <div className="mt-3 border-t border-[#F1EFE9] pt-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 font-medium text-[#52525B] transition-colors hover:text-[#18181B]"
        >
          <ChevronRight
            className={`h-3.5 w-3.5 text-[#71717A] transition-transform duration-150 ${
              open ? 'rotate-90 text-[#1D4ED8]' : ''
            }`}
            aria-hidden="true"
          />
          <span>
            Saved searches{' '}
            <span className="font-mono tabular-nums text-[#71717A]">({items.length})</span>
          </span>
        </button>

        {open && (
          <button
            type="button"
            onClick={onClear}
            className="text-[#A1A1AA] transition-colors hover:text-[#B91C1C]"
          >
            Clear
          </button>
        )}
      </div>

      {open && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 pl-5 text-[#52525B]">
          {items.map((term, idx) => (
            <span key={term} className="inline-flex items-center gap-2.5">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onSelect(term)}
                className={`${
                  monospace ? 'font-mono' : ''
                } text-[#3F3F46] underline decoration-[#D4D4D8] underline-offset-2 transition-colors hover:text-[#1D4ED8] hover:decoration-[#1D4ED8] disabled:opacity-50`}
              >
                {term}
              </button>
              {idx < items.length - 1 && (
                <span aria-hidden="true" className="text-[#D4D4D8]">
                  ·
                </span>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
