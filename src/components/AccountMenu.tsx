import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, RefreshCw } from 'lucide-react';

interface AccountMenuProps {
  displayName?: string | null;
  email?: string | null;
  onSwitchAccount: () => void;
  onSignOut: () => void;
  busy?: boolean;
}

export function AccountMenu({
  displayName,
  email,
  onSwitchAccount,
  onSignOut,
  busy = false,
}: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const label = email || displayName || 'Account';
  const initial = (displayName?.trim() || email?.trim() || 'A').charAt(0).toUpperCase();

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E2D8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18181B] transition-colors hover:bg-[#F7F5F0]"
      >
        <span
          className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#18181B] text-[11px] font-semibold text-white"
          aria-hidden="true"
        >
          {initial}
        </span>
        <span className="hidden max-w-[110px] truncate md:inline">
          {displayName?.split(/\s+/)[0] || 'Account'}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[#71717A] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          className="paper-card absolute right-0 top-[calc(100%+8px)] z-50 w-60 p-1.5 shadow-lg"
        >
          <div className="border-b border-[#F1EFE9] px-3 py-2">
            {displayName && (
              <p className="truncate text-xs font-semibold text-[#18181B]">{displayName}</p>
            )}
            <p className="truncate text-xs text-[#71717A]">{label}</p>
          </div>
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => {
              setOpen(false);
              onSwitchAccount();
            }}
            className="mt-1 flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-medium text-[#3F3F46] transition-colors hover:bg-[#F7F5F0] disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#71717A]" aria-hidden="true" />
            Switch account
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-medium text-[#B91C1C] transition-colors hover:bg-[#B91C1C]/5"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
