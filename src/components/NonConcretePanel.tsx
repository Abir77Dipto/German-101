import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Loader2,
  Plus,
  Search,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { NonConcreteCategory, NonConcreteEntry } from '../types';
import { speakGerman } from '../utils/formatters';
import { normalizeSearchKey } from '../utils/searchHistory';
import { GroupedTimelineList } from './GroupedTimelineList';
import { SavedSearchesDrawer } from './SavedSearchesDrawer';

interface NonConcretePanelProps {
  entries: NonConcreteEntry[];
  recentSearches: string[];
  onAddEntry: (entry: NonConcreteEntry) => void;
  onDeleteEntry: (id: string) => void;
  onRecordSearch: (term: string) => void;
  onClearSearches: () => void;
}

const CATEGORIES: NonConcreteCategory[] = [
  'Adjective',
  'Adverb',
  'Abstract',
  'Conjunction',
  'Preposition',
  'Other',
];

const SAMPLE_WORDS = ['quiet', 'always', 'hope', 'although', 'carefully'];

function getArticleColor(article?: string): string {
  if (article === 'der') return 'text-[#1D4ED8]';
  if (article === 'die') return 'text-[#B91C1C]';
  if (article === 'das') return 'text-[#0F766E]';
  return 'text-[#18181B]';
}

export function NonConcretePanel({
  entries,
  recentSearches,
  onAddEntry,
  onDeleteEntry,
  onRecordSearch,
  onClearSearches,
}: NonConcretePanelProps) {
  const [query, setQuery] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<'All' | NonConcreteCategory>('All');
  const [filterText, setFilterText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customEnglish, setCustomEnglish] = useState('');
  const [customGerman, setCustomGerman] = useState('');
  const [customCategory, setCustomCategory] = useState<NonConcreteCategory>('Adjective');
  const [customArticle, setCustomArticle] = useState('');
  const [customExEn, setCustomExEn] = useState('');
  const [customExDe, setCustomExDe] = useState('');
  const [customPair, setCustomPair] = useState('');
  const [customNote, setCustomNote] = useState('');

  const filteredEntries = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return entries.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.english.toLowerCase().includes(q) ||
        item.german.toLowerCase().includes(q) ||
        item.exampleEnglish.toLowerCase().includes(q) ||
        item.exampleGerman.toLowerCase().includes(q) ||
        (item.oppositeOrPair?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [entries, categoryFilter, filterText]);

  const runLookup = async (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned || isGenerating) return;

    onRecordSearch(cleaned);

    const norm = normalizeSearchKey(cleaned);
    const existing = entries.find(
      (e) => normalizeSearchKey(e.english) === norm || normalizeSearchKey(e.german) === norm
    );
    if (existing) {
      setError(null);
      setCategoryFilter('All');
      setFilterText(existing.german);
      setQuery('');
      return;
    }

    setIsGenerating(true);
    setError(null);
    try {
      const res = await fetch('/api/nonconcrete/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ word: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not look up word.');
      }
      onAddEntry(data.entry as NonConcreteEntry);
      setQuery('');
      setFilterText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to look up word right now.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runLookup(query);
  };

  const handleCustomSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!customEnglish.trim() || !customGerman.trim()) return;
    const entry: NonConcreteEntry = {
      id: `nc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      english: customEnglish.trim(),
      german: customGerman.trim(),
      category: customCategory,
      ...(customArticle.trim() ? { article: customArticle.trim().toLowerCase() } : {}),
      exampleEnglish: customExEn.trim(),
      exampleGerman: customExDe.trim(),
      ...(customPair.trim() ? { oppositeOrPair: customPair.trim() } : {}),
      ...(customNote.trim() ? { note: customNote.trim() } : {}),
      source: 'custom',
      createdAt: new Date().toISOString(),
    };
    onAddEntry(entry);
    setCustomEnglish('');
    setCustomGerman('');
    setCustomArticle('');
    setCustomExEn('');
    setCustomExDe('');
    setCustomPair('');
    setCustomNote('');
    setShowCustomForm(false);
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
      <section className="paper-card px-6 py-7 sm:px-9 sm:py-8">
        <div className="border-b border-[#EAE8E1] pb-5">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#18181B]">
            Non concrete
          </h1>
          <p className="mt-1.5 text-sm text-[#52525B]">
            Track German adjectives, adverbs, abstract nouns, conjunctions, and prepositions with examples and opposites.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-5">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <label htmlFor="nonconcrete-input" className="sr-only">
              Enter an adjective, adverb, abstract noun, or conjunction
            </label>
            <input
              id="nonconcrete-input"
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Enter any English or German adjective, adverb, abstract noun, or conjunction…"
              className="flex-1 rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-4 py-2.5 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={isGenerating || !query.trim()}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {isGenerating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              {isGenerating ? 'Saving…' : 'Look up & save'}
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#71717A]">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Try:</span>
              {SAMPLE_WORDS.map((word, idx) => (
                <span key={word} className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => void runLookup(word)}
                    className="text-[#52525B] underline decoration-[#D4D4D8] underline-offset-2 transition-colors hover:text-[#1D4ED8] hover:decoration-[#1D4ED8]"
                  >
                    {word}
                  </button>
                  {idx < SAMPLE_WORDS.length - 1 && <span aria-hidden="true">·</span>}
                </span>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowCustomForm((prev) => !prev)}
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 font-medium text-[#18181B] hover:text-[#1D4ED8]"
            >
              <Plus className="h-3.5 w-3.5" />
              {showCustomForm ? 'Close form' : 'Add your own'}
            </button>
          </div>

          <SavedSearchesDrawer
            items={recentSearches}
            disabled={isGenerating}
            onSelect={(item) => void runLookup(item)}
            onClear={onClearSearches}
          />

          {error && (
            <p className="mt-2.5 text-sm text-[#B91C1C]" role="alert">
              {error}
            </p>
          )}
        </form>

        {showCustomForm && (
          <form
            onSubmit={handleCustomSubmit}
            className="mt-5 grid gap-3 border-t border-[#EAE8E1] pt-5 sm:grid-cols-2"
          >
            <input
              type="text"
              required
              value={customEnglish}
              onChange={(e) => setCustomEnglish(e.target.value)}
              placeholder="English (e.g. quiet / calmly)"
              className="rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
            <div className="flex gap-2">
              <select
                aria-label="Optional article"
                value={customArticle}
                onChange={(e) => setCustomArticle(e.target.value)}
                className="rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-2.5 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              >
                <option value="">No art.</option>
                <option value="der">der</option>
                <option value="die">die</option>
                <option value="das">das</option>
              </select>
              <input
                type="text"
                required
                value={customGerman}
                onChange={(e) => setCustomGerman(e.target.value)}
                placeholder="German word (e.g. ruhig)"
                className="min-w-0 flex-1 rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value as NonConcreteCategory)}
                className="rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-3 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={customPair}
                onChange={(e) => setCustomPair(e.target.value)}
                placeholder="Opposite / pair"
                className="rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-3 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>
            <input
              type="text"
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="Optional grammar note"
              className="rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
            <input
              type="text"
              value={customExEn}
              onChange={(e) => setCustomExEn(e.target.value)}
              placeholder="Example in English"
              className="rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={customExDe}
                onChange={(e) => setCustomExDe(e.target.value)}
                placeholder="Example in German"
                className="min-w-0 flex-1 rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                className="whitespace-nowrap shrink-0 rounded-lg bg-[#18181B] px-4 py-2 text-sm font-medium text-white hover:bg-[#27272A]"
              >
                Save
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Saved entries organized by Month (and Year) */}
      <section className="paper-card px-6 py-6 sm:px-9">
        <div className="flex flex-col gap-3 border-b border-[#EAE8E1] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3.5 text-xs font-medium">
            {(['All', ...CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`border-b-2 pb-1 transition-colors ${
                  categoryFilter === cat
                    ? 'border-[#1D4ED8] text-[#18181B]'
                    : 'border-transparent text-[#71717A] hover:text-[#18181B]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-52">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A1A1AA]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter words…"
              className="w-full rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] py-1.5 pl-8 pr-2.5 text-xs text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <GroupedTimelineList
          items={filteredEntries}
          forceExpandAll={Boolean(filterText.trim() || categoryFilter !== 'All')}
          emptyMessage="No entries match this category yet."
          renderItems={(monthEntries) => (
            <ul className="divide-y divide-[#F3F1EC]">
              {monthEntries.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <span className="font-display text-xl font-semibold text-[#18181B]">
                        {item.article && (
                          <span className={`mr-1.5 ${getArticleColor(item.article)}`}>
                            {item.article}
                          </span>
                        )}
                        {item.german}
                      </span>
                      <span className="text-sm text-[#52525B]">{item.english}</span>
                      <span className="text-xs text-[#71717A]">
                        · {item.category}
                      </span>
                      {item.oppositeOrPair && (
                        <span className="text-xs text-[#71717A]">
                          · ↔ <span className="font-mono text-[#3F3F46]">{item.oppositeOrPair}</span>
                        </span>
                      )}
                    </div>

                    {(item.exampleGerman || item.exampleEnglish) && (
                      <p className="mt-1.5 text-sm text-[#3F3F46]">
                        {item.exampleGerman}
                        {item.exampleEnglish && (
                          <span className="ml-2 text-[#71717A]">— {item.exampleEnglish}</span>
                        )}
                      </p>
                    )}

                    {item.note && <p className="mt-1 text-xs text-[#71717A]">{item.note}</p>}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        speakGerman(item.article ? `${item.article} ${item.german}` : item.german)
                      }
                      aria-label={`Listen to ${item.german}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#A1A1AA] hover:bg-[#F2F1EE] hover:text-[#18181B]"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          item.id,
                          item.article ? `${item.article} ${item.german}` : item.german
                        )
                      }
                      aria-label={`Copy ${item.german}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#A1A1AA] hover:bg-[#F2F1EE] hover:text-[#18181B]"
                    >
                      {copiedId === item.id ? (
                        <Check className="h-4 w-4 text-[#0F766E]" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(item.id)}
                      aria-label={`Remove ${item.german}`}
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
