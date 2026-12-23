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
import type { GrammaticalGender, LocationalEntry } from '../types';
import { speakGerman } from '../utils/formatters';
import { GroupedTimelineList } from './GroupedTimelineList';
import { SavedSearchesDrawer } from './SavedSearchesDrawer';

interface LocationalPanelProps {
  entries: LocationalEntry[];
  recentSearches: string[];
  onAddEntries: (items: LocationalEntry[]) => void;
  onDeleteEntry: (id: string) => void;
  onRecordSearch: (term: string) => void;
  onClearSearches: () => void;
}

const SAMPLE_PROMPTS = [
  'in the bakery, hotel, park, trees',
  'on the table / bed / wall',
  'under the chair / bridge',
  'at the cinema / station',
];

const GENDER_META: Array<{
  id: GrammaticalGender;
  label: string;
  short: string;
  color: string;
  dative: string;
  accusative: string;
}> = [
  {
    id: 'der',
    label: 'Masculine (der)',
    short: 'der',
    color: 'text-[#1D4ED8]',
    dative: 'in + dem = im',
    accusative: 'in + den = in den',
  },
  {
    id: 'die',
    label: 'Feminine (die)',
    short: 'die',
    color: 'text-[#B91C1C]',
    dative: 'in + der = in der',
    accusative: 'in + die = in die',
  },
  {
    id: 'das',
    label: 'Neuter (das)',
    short: 'das',
    color: 'text-[#0F766E]',
    dative: 'in + dem = im',
    accusative: 'in + das = ins',
  },
  {
    id: 'plural',
    label: 'Plural (die)',
    short: 'plural',
    color: 'text-[#6D28D9]',
    dative: 'in + den …-n',
    accusative: 'in + die',
  },
];

function getGenderColor(gender: GrammaticalGender): string {
  if (gender === 'der') return 'text-[#1D4ED8]';
  if (gender === 'die') return 'text-[#B91C1C]';
  if (gender === 'das') return 'text-[#0F766E]';
  return 'text-[#6D28D9]';
}

function getGenderLabel(gender: GrammaticalGender): string {
  if (gender === 'der') return 'Masculine (der)';
  if (gender === 'die') return 'Feminine (die)';
  if (gender === 'das') return 'Neuter (das)';
  return 'Plural (die)';
}

function highlightPhrase(sentence: string, phrase: string, colorClass: string) {
  if (!phrase) return sentence;
  const idx = sentence.toLowerCase().indexOf(phrase.toLowerCase());
  if (idx === -1) return sentence;
  return (
    <>
      {sentence.slice(0, idx)}
      <span className={`font-semibold underline decoration-2 underline-offset-4 ${colorClass}`}>
        {sentence.slice(idx, idx + phrase.length)}
      </span>
      {sentence.slice(idx + phrase.length)}
    </>
  );
}

export function LocationalPanel({
  entries,
  recentSearches,
  onAddEntries,
  onDeleteEntry,
  onRecordSearch,
  onClearSearches,
}: LocationalPanelProps) {
  const [prompt, setPrompt] = useState('');
  const [caseMode, setCaseMode] = useState<'dative' | 'accusative'>('dative');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [genderFilter, setGenderFilter] = useState<'all' | GrammaticalGender>('all');
  const [caseFilter, setCaseFilter] = useState<'all' | 'dative' | 'accusative'>('all');
  const [filterText, setFilterText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customEnglish, setCustomEnglish] = useState('');
  const [customGerman, setCustomGerman] = useState('');
  const [customPreposition, setCustomPreposition] = useState('in');
  const [customNoun, setCustomNoun] = useState('');
  const [customPhrase, setCustomPhrase] = useState('');
  const [customGender, setCustomGender] = useState<GrammaticalGender>('der');
  const [customCase, setCustomCase] = useState<'dative' | 'accusative'>('dative');
  const [customNote, setCustomNote] = useState('');

  const filteredEntries = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return entries.filter((item) => {
      if (genderFilter !== 'all' && item.gender !== genderFilter) return false;
      if (caseFilter !== 'all' && item.caseUsed !== caseFilter) return false;
      if (!q) return true;
      return (
        item.english.toLowerCase().includes(q) ||
        item.german.toLowerCase().includes(q) ||
        item.noun.toLowerCase().includes(q) ||
        item.phrase.toLowerCase().includes(q) ||
        item.preposition.toLowerCase().includes(q)
      );
    });
  }, [entries, genderFilter, caseFilter, filterText]);

  const runGenerate = async (raw: string, selectedCase: 'dative' | 'accusative' = caseMode) => {
    const cleaned = raw.trim();
    if (!cleaned || isGenerating) return;

    onRecordSearch(cleaned);
    setIsGenerating(true);
    setError(null);

    try {
      const res = await fetch('/api/locational/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: cleaned, caseUsed: selectedCase }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate locational sentences.');
      }
      const created = Array.isArray(data.entries) ? (data.entries as LocationalEntry[]) : [];
      if (created.length === 0) {
        throw new Error('No locational sentences returned. Try another place or preposition.');
      }
      onAddEntries(created);
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate sentences right now.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runGenerate(prompt, caseMode);
  };

  const handleCustomSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!customEnglish.trim() || !customGerman.trim()) return;
    const entry: LocationalEntry = {
      id: `loc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      english: customEnglish.trim(),
      german: customGerman.trim(),
      preposition: customPreposition.trim() || 'in',
      noun: customNoun.trim() || 'Ort',
      gender: customGender,
      caseUsed: customCase,
      phrase: customPhrase.trim() || customPreposition.trim(),
      ...(customNote.trim() ? { note: customNote.trim() } : {}),
      source: 'custom',
      createdAt: new Date().toISOString(),
    };
    onAddEntries([entry]);
    setCustomEnglish('');
    setCustomGerman('');
    setCustomNoun('');
    setCustomPhrase('');
    setCustomNote('');
    setShowCustomForm(false);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Main header & fast generator */}
      <section className="paper-card px-6 py-7 sm:px-9 sm:py-8">
        <div className="flex flex-col gap-4 border-b border-[#EAE8E1] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#18181B]">
              German locational
            </h1>
            <p className="mt-1.5 text-sm text-[#52525B]">
              Compare masculine, feminine, neuter, and plural locations side by side (Wo? dative vs. Wohin? accusative).
            </p>
          </div>

          <div
            className="flex shrink-0 items-center gap-1 rounded-lg bg-[#EFECE6] p-1"
            role="group"
            aria-label="Locational case mode"
          >
            <button
              type="button"
              onClick={() => setCaseMode('dative')}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                caseMode === 'dative'
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Location (Wo? · Dat)
            </button>
            <button
              type="button"
              onClick={() => setCaseMode('accusative')}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                caseMode === 'accusative'
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Direction (Wohin? · Acc)
            </button>
          </div>
        </div>

        {/* Gender contrast cheat sheet */}
        <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-b border-[#F0EFEA] pb-5 text-xs sm:grid-cols-4">
          {GENDER_META.map((g) => (
            <div key={g.id}>
              <p className={`font-semibold ${g.color}`}>{g.label}</p>
              <p className="mt-0.5 font-mono text-[#18181B]">
                {caseMode === 'dative' ? g.dative : g.accusative}
              </p>
            </div>
          ))}
        </div>

        <form onSubmit={handleGenerateSubmit} className="mt-5">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <label htmlFor="locational-input" className="sr-only">
              Enter a place, preposition, or locational sentence
            </label>
            <input
              id="locational-input"
              type="text"
              value={prompt}
              onChange={(e) => {
                setPrompt(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Enter a place, preposition, or sentence (e.g. under the bridge, in the forest)…"
              className="flex-1 rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-4 py-2.5 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={isGenerating || !prompt.trim()}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {isGenerating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              {isGenerating ? 'Generating…' : 'Generate'}
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#71717A]">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Try:</span>
              {SAMPLE_PROMPTS.map((sample, idx) => (
                <span key={sample} className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => void runGenerate(sample, caseMode)}
                    className="text-[#52525B] underline decoration-[#D4D4D8] underline-offset-2 transition-colors hover:text-[#1D4ED8] hover:decoration-[#1D4ED8]"
                  >
                    {sample}
                  </button>
                  {idx < SAMPLE_PROMPTS.length - 1 && <span aria-hidden="true">·</span>}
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
            onSelect={(item) => void runGenerate(item, caseMode)}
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
              placeholder="English sentence (e.g. He hears something in the park.)"
              className="rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
            <input
              type="text"
              required
              value={customGerman}
              onChange={(e) => setCustomGerman(e.target.value)}
              placeholder="German sentence (e.g. Er hört etwas im Park.)"
              className="rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={customPreposition}
                onChange={(e) => setCustomPreposition(e.target.value)}
                placeholder="Prep (in)"
                className="rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-3 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
              <input
                type="text"
                value={customNoun}
                onChange={(e) => setCustomNoun(e.target.value)}
                placeholder="Noun (Park)"
                className="col-span-2 rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-3 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>
            <input
              type="text"
              value={customPhrase}
              onChange={(e) => setCustomPhrase(e.target.value)}
              placeholder="Highlighted phrase (e.g. im Park)"
              className="rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={customGender}
                onChange={(e) => setCustomGender(e.target.value as GrammaticalGender)}
                className="rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-3 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              >
                <option value="der">Masculine (der)</option>
                <option value="die">Feminine (die)</option>
                <option value="das">Neuter (das)</option>
                <option value="plural">Plural (die)</option>
              </select>
              <select
                value={customCase}
                onChange={(e) => setCustomCase(e.target.value as 'dative' | 'accusative')}
                className="rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-3 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              >
                <option value="dative">Dative (Wo?)</option>
                <option value="accusative">Accusative (Wohin?)</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="Optional note (e.g. in + dem = im)"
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

      {/* Saved locational sentences organized by Month (and Year) */}
      <section className="paper-card px-6 py-6 sm:px-9">
        <div className="flex flex-col gap-3 border-b border-[#EAE8E1] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-4 text-xs font-medium">
            <button
              type="button"
              onClick={() => setGenderFilter('all')}
              className={`border-b-2 pb-1 transition-colors ${
                genderFilter === 'all'
                  ? 'border-[#18181B] text-[#18181B]'
                  : 'border-transparent text-[#71717A] hover:text-[#18181B]'
              }`}
            >
              All ({entries.length})
            </button>
            {GENDER_META.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGenderFilter(g.id)}
                className={`border-b-2 pb-1 transition-colors ${
                  genderFilter === g.id
                    ? `border-current ${g.color}`
                    : 'border-transparent text-[#71717A] hover:text-[#18181B]'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by case"
              value={caseFilter}
              onChange={(e) => setCaseFilter(e.target.value as 'all' | 'dative' | 'accusative')}
              className="rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-2.5 py-1.5 text-xs text-[#3F3F46] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            >
              <option value="all">Both cases</option>
              <option value="dative">Wo? (Dative)</option>
              <option value="accusative">Wohin? (Acc.)</option>
            </select>
            <div className="relative w-44 sm:w-52">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A1A1AA]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filter sentences…"
                className="w-full rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] py-1.5 pl-8 pr-2.5 text-xs text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        <GroupedTimelineList
          items={filteredEntries}
          forceExpandAll={Boolean(filterText.trim() || genderFilter !== 'all' || caseFilter !== 'all')}
          emptyMessage="No locational sentences match your filter yet."
          renderItems={(monthEntries) => (
            <ul className="divide-y divide-[#F3F1EC]">
              {monthEntries.map((item) => {
                const colorClass = getGenderColor(item.gender);
                return (
                  <li
                    key={item.id}
                    className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-[#52525B]">{item.english}</p>
                      <p className="mt-0.5 font-display text-xl font-medium text-[#18181B]">
                        {highlightPhrase(item.german, item.phrase, colorClass)}
                      </p>
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#71717A]">
                        <span className={`font-semibold ${colorClass}`}>
                          {getGenderLabel(item.gender)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[#3F3F46]">{item.phrase}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.caseUsed === 'dative' ? 'Dative (Wo?)' : 'Accusative (Wohin?)'}</span>
                        {item.note && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.note}</span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => speakGerman(item.german)}
                        aria-label={`Listen to ${item.german}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#A1A1AA] hover:bg-[#F2F1EE] hover:text-[#18181B]"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopy(item.id, `${item.english} — ${item.german}`)}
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
                );
              })}
            </ul>
          )}
        />
      </section>
    </div>
  );
}
