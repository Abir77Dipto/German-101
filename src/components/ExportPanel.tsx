import { useMemo, useState } from 'react';
import { Check, Copy, Download, LogOut, RotateCcw } from 'lucide-react';
import type { VerbEntry } from '../types';
import {
  downloadTextFile,
  formatNotebookToMarkdown,
  formatVerbToPlainText,
} from '../utils/formatters';

interface ExportPanelProps {
  verbs: VerbEntry[];
  userEmail: string;
  onSignOut: () => void;
  onRequestReset: () => void;
}

export function ExportPanel({ verbs, userEmail, onSignOut, onRequestReset }: ExportPanelProps) {
  const [format, setFormat] = useState<'markdown' | 'plain'>('markdown');
  const [includeConjugation, setIncludeConjugation] = useState(false);
  const [copied, setCopied] = useState(false);

  const output = useMemo(() => {
    if (format === 'markdown') {
      return formatNotebookToMarkdown(verbs, includeConjugation);
    }
    return verbs.map((v) => formatVerbToPlainText(v, includeConjugation)).join('\n\n────────────────────────\n\n');
  }, [verbs, format, includeConjugation]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const ext = format === 'markdown' ? 'md' : 'txt';
    downloadTextFile(`verbenheft-notes.${ext}`, output);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="paper-card px-6 py-7 sm:px-9">
        <div className="flex flex-col gap-4 border-b border-[#EAE8E1] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#18181B]">
              Export your notebook
            </h1>
            <p className="mt-1.5 text-sm text-[#52525B]">
              All {verbs.length} verb sheets are saved in the app under your account. Copy or download them anytime as Markdown or plain text.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#E5E3DC] bg-white px-4 py-2 text-sm font-medium text-[#18181B] transition-colors hover:bg-[#F5F4F0]"
            >
              {copied ? <Check className="h-4 w-4 text-[#0F766E]" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copied' : 'Copy all'}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF]"
            >
              <Download className="h-4 w-4" />
              Download .{format === 'markdown' ? 'md' : 'txt'}
            </button>
          </div>
        </div>

        {/* Options bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 rounded-lg bg-[#EFECE6] p-1">
            <button
              type="button"
              onClick={() => setFormat('markdown')}
              className={`whitespace-nowrap shrink-0 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                format === 'markdown'
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Markdown
            </button>
            <button
              type="button"
              onClick={() => setFormat('plain')}
              className={`whitespace-nowrap shrink-0 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                format === 'plain'
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Plain text
            </button>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#3F3F46]">
            <input
              type="checkbox"
              checked={includeConjugation}
              onChange={(e) => setIncludeConjugation(e.target.checked)}
              className="h-4 w-4 rounded border-[#D4D4D8] text-[#1D4ED8] focus:ring-[#1D4ED8]"
            />
            Include full present-tense table
          </label>
        </div>

        <pre className="mt-5 max-h-[520px] overflow-auto rounded-lg border border-[#EAE8E1] bg-[#FAF9F7] p-5 font-mono text-xs leading-relaxed text-[#27272A] whitespace-pre-wrap">
          {output || 'Your notebook is empty.'}
        </pre>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0EFEA] pt-4 text-xs text-[#71717A]">
          <div className="flex flex-wrap items-center gap-3">
            <span>Signed in as {userEmail}</span>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1 font-medium text-[#52525B] transition-colors hover:text-[#18181B]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
          <button
            type="button"
            onClick={onRequestReset}
            className="inline-flex items-center gap-1.5 font-medium text-[#52525B] transition-colors hover:text-[#B91C1C]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to initial 8 verbs
          </button>
        </div>
      </div>
    </div>
  );
}
