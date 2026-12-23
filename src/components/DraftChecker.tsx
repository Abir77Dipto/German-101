import { useState, type FormEvent } from 'react';
import { Loader2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { DraftCheckResult, DraftHistoryItem, VerbEntry } from '../types';
import { USER_OFFNEN_DRAFT_SAMPLE } from '../data/seedVerbs';
import { buildFullGermanSentence, getGenderAccentClasses } from '../utils/formatters';
import { normalizeSearchKey } from '../utils/searchHistory';
import { GroupedTimelineList } from './GroupedTimelineList';

interface DraftCheckerProps {
  history: DraftHistoryItem[];
  onSaveVerb: (verb: VerbEntry) => void;
  onUpsertHistory: (draftText: string, checkResult: DraftCheckResult) => void;
  onDeleteHistoryItem: (id: string) => void;
  onClearHistory: () => void;
}

export function DraftChecker({
  history,
  onSaveVerb,
  onUpsertHistory,
  onDeleteHistoryItem,
  onClearHistory,
}: DraftCheckerProps) {
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DraftCheckResult | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  const upsertDraftHistory = (draftText: string, checkResult: DraftCheckResult) => {
    onUpsertHistory(draftText, checkResult);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;

    // Reuse cached review when the exact same draft is submitted again (avoid redundancy)
    const key = normalizeSearchKey(cleaned);
    const cached = history.find((item) => normalizeSearchKey(item.draft) === key);
    if (cached) {
      setError(null);
      setResult(cached.result);
      upsertDraftHistory(cleaned, cached.result);
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);
    setSavedId(null);

    try {
      const response = await fetch('/api/verbs/check-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleaned }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not review this draft.');
      }

      const checked = data as DraftCheckResult;
      setResult(checked);
      upsertDraftHistory(cleaned, checked);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = () => {
    if (!result) return;
    onSaveVerb(result.verbEntry);
    setSavedId(result.verbEntry.id);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="paper-card px-6 py-7 sm:px-9">
        <div className="flex flex-col gap-3 border-b border-[#EAE8E1] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#18181B]">
              Check a rough draft
            </h1>
            <p className="mt-1.5 text-[15px] text-[#52525B]">
              Paste your practice sentences to catch umlauts, spelling, verb prefixes, and accusative articles — then save the cleaned sheet to your notebook.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDraft(USER_OFFNEN_DRAFT_SAMPLE);
              setResult(null);
              setError(null);
            }}
            className="whitespace-nowrap shrink-0 text-xs font-medium text-[#1D4ED8] hover:underline"
          >
            Load your “offnen” sample
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5">
          <label htmlFor="draft-textarea" className="sr-only">
            German verb draft
          </label>
          <textarea
            id="draft-textarea"
            rows={8}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Example:\nTo drink - trinken\nich trinke der Kaffee\ndu trinkst die wasser\nwir trinken das Säfte`}
            className="w-full rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-4 py-3 font-mono text-sm leading-relaxed text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          />

          {error && (
            <p className="mt-3 text-sm text-[#B91C1C]" role="alert">
              {error}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono tabular-nums text-xs text-[#71717A]">
              {draft.length} / 2,500 characters
            </span>

            <div className="flex items-center gap-2">
              {(draft || result) && (
                <button
                  type="button"
                  onClick={() => {
                    setDraft('');
                    setResult(null);
                    setError(null);
                    setSavedId(null);
                  }}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#E5E3DC] bg-white px-4 py-2 text-sm font-medium text-[#52525B] transition-colors hover:bg-[#F5F4F0]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}

              <button
                type="submit"
                disabled={loading || !draft.trim()}
                className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#1D4ED8] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {loading ? 'Checking draft…' : 'Check draft'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {result && (
        <div className="paper-card px-6 py-7 sm:px-9">
          <div className="flex flex-col gap-4 border-b border-[#EAE8E1] pb-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#18181B]">
                Review for {result.verbEntry.english} —{' '}
                <span className="italic">{result.verbEntry.infinitive}</span>
              </h2>
              <p className="mt-1.5 text-[15px] leading-relaxed text-[#52525B]">{result.summary}</p>
            </div>

            <button
              type="button"
              onClick={handleSave}
              disabled={savedId === result.verbEntry.id}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#18181B] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#27272A] disabled:bg-[#0F766E]"
            >
              <Plus className="h-4 w-4" />
              {savedId === result.verbEntry.id ? 'Saved to notebook' : 'Save verb sheet'}
            </button>
          </div>

          {result.corrections.length > 0 ? (
            <section className="pt-6">
              <h3 className="text-sm font-semibold text-[#18181B]">
                Corrections ({result.corrections.length})
              </h3>
              <ul className="mt-3 divide-y divide-[#F0EFEA]">
                {result.corrections.map((item, idx) => (
                  <li key={`${item.original}-${idx}`} className="py-3.5">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-sm">
                      <span className="font-mono text-[#B91C1C] line-through">{item.original}</span>
                      <span className="text-[#A1A1AA]" aria-hidden="true">→</span>
                      <span className="font-mono font-medium text-[#0F766E]">{item.corrected}</span>
                      <span className="text-xs text-[#71717A]">· {item.issue}</span>
                    </div>
                    <p className="mt-1 text-sm text-[#52525B]">{item.explanation}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className="pt-5 text-sm text-[#0F766E]">
              No errors found — every sentence in your draft looks clean.
            </p>
          )}

          <section className="mt-6 border-t border-[#EAE8E1] pt-6">
            <h3 className="text-sm font-semibold text-[#18181B]">
              Clean 4-sentence sheet ({result.verbEntry.english} — {result.verbEntry.infinitive})
            </h3>
            <ol className="mt-3 divide-y divide-[#F0EFEA]">
              {result.verbEntry.examples.map((ex, i) => {
                const accent = getGenderAccentClasses(ex.gender);
                return (
                  <li key={ex.id} className="flex items-start gap-3 py-3 text-[15px]">
                    <span className="font-mono tabular-nums mt-0.5 text-sm text-[#A1A1AA]">
                      {i + 1}.
                    </span>
                    <div>
                      <p className="text-[#52525B]">{ex.english}</p>
                      <p className="mt-0.5 text-[#18181B]">
                        {buildFullGermanSentence(ex)}{' '}
                        <span className="text-sm text-[#71717A]">
                          (
                          <span className={`font-semibold ${accent.text}`}>
                            {ex.gender === 'plural' ? 'die' : ex.baseArticle}
                          </span>{' '}
                          {ex.noun}
                          {ex.gender === 'plural' ? ', plural' : ''})
                        </span>
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
      )}

      {history.length > 0 && (
        <section className="paper-card px-6 py-6 sm:px-9">
          <div className="flex items-center justify-between border-b border-[#EAE7DF] pb-3">
            <h2 className="text-sm font-semibold text-[#18181B]">
              Saved draft checks{' '}
              <span className="font-mono tabular-nums font-normal text-[#71717A]">
                ({history.length})
              </span>
            </h2>
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1 text-xs text-[#71717A] transition-colors hover:text-[#B91C1C]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>
          <GroupedTimelineList
            items={history}
            renderItems={(monthDrafts) => (
              <ul className="divide-y divide-[#F1EFE9]">
                {monthDrafts.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(item.draft);
                        setResult(item.result);
                        setError(null);
                        setSavedId(null);
                      }}
                      className="min-w-0 flex-1 text-left transition-colors hover:text-[#1D4ED8]"
                    >
                      <p className="truncate text-sm font-medium text-[#18181B]">
                        {item.result.verbEntry.english} — {item.result.verbEntry.infinitive}
                      </p>
                      <p className="truncate font-mono text-xs text-[#71717A]">
                        {item.draft.replace(/\n+/g, ' · ')}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteHistoryItem(item.id)}
                      aria-label={`Remove saved draft for ${item.result.verbEntry.infinitive}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#A1A1AA] hover:bg-[#B91C1C]/5 hover:text-[#B91C1C]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          />
        </section>
      )}
    </div>
  );
}
