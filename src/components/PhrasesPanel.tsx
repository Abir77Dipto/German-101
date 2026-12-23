import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Loader2,
  Search,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { SavedPhraseEntry, TranslationResult, TranslationTone } from '../types';
import { speakGerman } from '../utils/formatters';
import { normalizeSearchKey } from '../utils/searchHistory';
import { GroupedTimelineList } from './GroupedTimelineList';
import { SavedSearchesDrawer } from './SavedSearchesDrawer';

interface PhrasesPanelProps {
  phrases: SavedPhraseEntry[];
  recentSearches: string[];
  onSavePhrase: (result: TranslationResult) => void;
  onDeletePhrase: (id: string) => void;
  onRecordSearch: (term: string) => void;
  onClearSearches: () => void;
}

const SAMPLE_SENTENCES = [
  'Where is the train station?',
  'Could you speak a bit slower, please?',
  'I am learning German every day.',
];

export function PhrasesPanel({
  phrases,
  recentSearches,
  onSavePhrase,
  onDeletePhrase,
  onRecordSearch,
  onClearSearches,
}: PhrasesPanelProps) {
  const [input, setInput] = useState('');
  const [tone, setTone] = useState<TranslationTone>('informal');
  const [isTranslating, setIsTranslating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const recordSearch = (term: string) => {
    onRecordSearch(term);
  };

  const filteredPhrases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return phrases;
    return phrases.filter(
      (p) =>
        p.english.toLowerCase().includes(q) ||
        p.german.toLowerCase().includes(q) ||
        (p.grammarNote?.toLowerCase().includes(q) ?? false)
    );
  }, [phrases, searchQuery]);

  const handleTranslateAndSave = async (rawText: string) => {
    const cleaned = rawText.trim();
    if (!cleaned || isTranslating) return;

    recordSearch(cleaned);

    // Avoid redundant API call when the exact English phrase + register is already saved
    const norm = normalizeSearchKey(cleaned);
    const alreadySaved = phrases.find(
      (p) => p.tone === tone && normalizeSearchKey(p.english) === norm
    );
    if (alreadySaved) {
      setError(null);
      setSearchQuery(alreadySaved.english);
      setInput('');
      return;
    }

    setIsTranslating(true);
    setError(null);
    try {
      const response = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleaned, tone, mode: 'phrase' }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not translate sentence.');
      }

      const result = data.translation as TranslationResult;
      onSavePhrase(result);
      setInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to translate right now.');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleTranslateAndSave(input);
  };

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Quick sentence translator */}
      <section className="paper-card px-6 py-7 sm:px-9 sm:py-8">
        <div className="flex flex-col gap-4 border-b border-[#EAE8E1] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#18181B]">
              German phrases
            </h1>
            <p className="mt-1.5 text-sm text-[#52525B]">
              Save translated sentences and everyday expressions. Sentences from the Translate tab are also added here automatically.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1 rounded-lg bg-[#EFECE6] p-1">
            <button
              type="button"
              onClick={() => setTone('informal')}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tone === 'informal'
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Everyday (du)
            </button>
            <button
              type="button"
              onClick={() => setTone('formal')}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tone === 'formal'
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Formal (Sie)
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <label htmlFor="phrase-input" className="sr-only">
              English sentence or phrase
            </label>
            <input
              id="phrase-input"
              type="text"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Enter an English sentence to translate & save…"
              className="flex-1 rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-4 py-2.5 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={isTranslating || !input.trim()}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#18181B] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#27272A] disabled:opacity-50"
            >
              {isTranslating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              {isTranslating ? 'Saving…' : 'Translate & save'}
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#71717A]">
            <span>Try:</span>
            {SAMPLE_SENTENCES.map((sample, idx) => (
              <span key={sample} className="inline-flex items-center gap-2">
                <button
                  type="button"
                  disabled={isTranslating}
                  onClick={() => void handleTranslateAndSave(sample)}
                  className="text-[#52525B] underline decoration-[#D4D4D8] underline-offset-2 transition-colors hover:text-[#1D4ED8] hover:decoration-[#1D4ED8]"
                >
                  {sample}
                </button>
                {idx < SAMPLE_SENTENCES.length - 1 && <span aria-hidden="true">·</span>}
              </span>
            ))}
          </div>

          <SavedSearchesDrawer
            items={recentSearches}
            onSelect={(item) => {
              setInput(item);
              setSearchQuery(item);
            }}
            onClear={onClearSearches}
          />

          {error && (
            <p className="mt-2.5 text-sm text-[#B91C1C]" role="alert">
              {error}
            </p>
          )}
        </form>
      </section>

      {/* Saved phrases list organized by Month (and Year) */}
      <section className="paper-card px-6 py-6 sm:px-9">
        <div className="flex flex-col gap-3 border-b border-[#EAE8E1] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold text-[#18181B]">
            Saved phrases ({phrases.length})
          </h2>
          {phrases.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A1A1AA]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchQuery.trim()) {
                    recordSearch(searchQuery);
                  }
                }}
                placeholder="Filter phrases…"
                className="w-full rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] py-1.5 pl-9 pr-3 text-xs text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>
          )}
        </div>

        <GroupedTimelineList
          items={filteredPhrases}
          forceExpandAll={Boolean(searchQuery.trim())}
          emptyMessage={
            phrases.length === 0
              ? 'No phrases saved yet. Translate any sentence above or in the Translate tab.'
              : `No phrases match “${searchQuery}”.`
          }
          renderItems={(monthPhrases) => (
            <ul className="divide-y divide-[#F3F1EC]">
              {monthPhrases.map((phrase) => (
                <li
                  key={phrase.id}
                  className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-medium text-[#18181B]">{phrase.english}</p>
                    <p className="mt-0.5 text-sm text-[#52525B]">{phrase.german}</p>
                    <p className="mt-1 text-xs text-[#71717A]">
                      <span>
                        {phrase.tone === 'formal'
                          ? 'Formal (Sie)'
                          : phrase.tone === 'informal'
                            ? 'Everyday (du)'
                            : 'Standard'}
                      </span>
                      {phrase.grammarNote && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{phrase.grammarNote}</span>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => speakGerman(phrase.german)}
                      aria-label={`Listen to ${phrase.german}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#A1A1AA] hover:bg-[#F2F1EE] hover:text-[#18181B]"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy(phrase.id, phrase.german)}
                      aria-label={`Copy ${phrase.german}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#A1A1AA] hover:bg-[#F2F1EE] hover:text-[#18181B]"
                    >
                      {copiedId === phrase.id ? (
                        <Check className="h-4 w-4 text-[#0F766E]" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePhrase(phrase.id)}
                      aria-label={`Remove ${phrase.german}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#A1A1AA] hover:bg-[#B91C1C]/5 hover:text-[#B91C1C]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        />
      </section>
    </div>
  );
}
