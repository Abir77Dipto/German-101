import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Loader2,
  RotateCcw,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  SavedNounEntry,
  TranslationHistoryItem,
  TranslationResult,
  TranslationTone,
} from '../types';
import { speakGerman } from '../utils/formatters';
import { GroupedTimelineList } from './GroupedTimelineList';

interface TranslatorPanelProps {
  history: TranslationHistoryItem[];
  savedNouns: SavedNounEntry[];
  onSaveNoun: (result: TranslationResult) => void;
  onSavePhrase: (result: TranslationResult) => void;
  onDeleteNoun: (id: string) => void;
  onAddHistory: (result: TranslationResult) => void;
  onClearHistory: () => void;
  onCreateVerbSheet: (verb: string) => void;
  isGeneratingVerb: boolean;
}

const SAMPLE_PHRASES = [
  'chair',
  'kitchen',
  'sleepy',
  'Please close the window',
];

const TONE_OPTIONS: Array<{ id: TranslationTone; label: string }> = [
  { id: 'neutral', label: 'Standard' },
  { id: 'informal', label: 'Everyday (du)' },
  { id: 'formal', label: 'Formal (Sie)' },
];

export function TranslatorPanel({
  history,
  savedNouns,
  onSaveNoun,
  onSavePhrase,
  onDeleteNoun,
  onAddHistory,
  onClearHistory,
  onCreateVerbSheet,
  isGeneratingVerb,
}: TranslatorPanelProps) {
  const [text, setText] = useState('');
  const [tone, setTone] = useState<TranslationTone>('neutral');
  const [isTranslating, setIsTranslating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TranslationResult | null>(
    () => history[0]?.result ?? null
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const runTranslate = async (inputText: string, selectedTone: TranslationTone) => {
    const cleaned = inputText.trim();
    if (!cleaned || isTranslating) return;

    // Instant client-side cache hit for repeated translations in the same register
    const normalized = cleaned.toLowerCase().replace(/\s+/g, ' ');
    const cachedHit = history.find(
      (h) =>
        h.result.tone === selectedTone &&
        h.result.english.trim().toLowerCase().replace(/\s+/g, ' ') === normalized
    );
    if (cachedHit) {
      setError(null);
      setResult(cachedHit.result);
      onAddHistory(cachedHit.result);
      return;
    }

    setIsTranslating(true);
    setError(null);

    try {
      const response = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleaned, tone: selectedTone }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not translate text.');
      }

      const translated = data.translation as TranslationResult;
      setResult(translated);
      onAddHistory(translated);

      // Route nouns (with both singular & plural) to "German words for nouns",
      // and translated phrases/sentences to "German phrases"
      const pos = translated.partOfSpeech.toLowerCase();
      const wordCount = translated.english.trim().split(/\s+/).length;
      if (translated.article && translated.german) {
        onSaveNoun(translated);
      } else if (
        pos.includes('phrase') ||
        pos.includes('sentence') ||
        pos.includes('question') ||
        pos.includes('expression') ||
        wordCount >= 3
      ) {
        onSavePhrase(translated);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to translate right now.');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runTranslate(text, tone);
  };

  const handleToneChange = (nextTone: TranslationTone) => {
    setTone(nextTone);
    if (text.trim()) {
      void runTranslate(text, nextTone);
    } else if (result) {
      setText(result.english);
      void runTranslate(result.english, nextTone);
    }
  };

  const handleCopy = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      setCopiedKey(null);
    }
  };

  const getArticleColor = (article?: string): string => {
    if (!article) return 'text-[#18181B]';
    if (article === 'der') return 'text-[#1D4ED8]';
    if (article === 'die') return 'text-[#B91C1C]';
    if (article === 'das') return 'text-[#0F766E]';
    return 'text-[#6D28D9]';
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Main translator card */}
      <section className="paper-card px-6 py-7 sm:px-9 sm:py-8">
        <div className="flex flex-col gap-4 border-b border-[#EAE8E1] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#18181B]">
              English to German
            </h1>
            <p className="mt-1.5 text-sm text-[#52525B]">
              Translate words, nouns with articles, or sentences. Verbs can become 4-sentence sheets in one click.
            </p>
          </div>

          <div
            className="flex shrink-0 items-center gap-1 rounded-lg bg-[#EFECE6] p-1"
            role="group"
            aria-label="German register"
          >
            {TONE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleToneChange(opt.id)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  tone === opt.id
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5">
          <label htmlFor="translate-input" className="sr-only">
            English word, phrase, or sentence
          </label>
          <textarea
            id="translate-input"
            rows={2}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                void runTranslate(text, tone);
              }
            }}
            placeholder="Type an English noun, word, or sentence (e.g. chair, kitchen, sleepy)…"
            className="w-full resize-none rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-4 py-3 text-base text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#71717A]">
              <span>Try:</span>
              {SAMPLE_PHRASES.map((phrase, idx) => (
                <span key={phrase} className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isTranslating}
                    onClick={() => {
                      setText(phrase);
                      void runTranslate(phrase, tone);
                    }}
                    className="text-[#52525B] underline decoration-[#D4D4D8] underline-offset-2 transition-colors hover:text-[#1D4ED8] hover:decoration-[#1D4ED8]"
                  >
                    {phrase}
                  </button>
                  {idx < SAMPLE_PHRASES.length - 1 && <span aria-hidden="true">·</span>}
                </span>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {text && (
                <button
                  type="button"
                  onClick={() => {
                    setText('');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#E5E3DC] bg-white px-3.5 py-2 text-xs font-medium text-[#52525B] hover:bg-[#F5F4F0]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
              <button
                type="submit"
                disabled={isTranslating || !text.trim()}
                className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#1D4ED8] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isTranslating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowRight className="h-4 w-4" />
                )}
                {isTranslating ? 'Translating…' : 'Translate'}
              </button>
            </div>
          </div>

          {error && (
            <p className="mt-3 text-sm text-[#B91C1C]" role="alert">
              {error}
            </p>
          )}
        </form>

        {/* Translation result */}
        {result && (
          <div className="mt-7 border-t border-[#EAE8E1] pt-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#52525B]">{result.english}</p>
                <p className="mt-1 font-display text-3xl font-semibold leading-snug text-[#18181B] sm:text-4xl">
                  {result.article && (
                    <span className={`mr-2 ${getArticleColor(result.article)}`}>
                      {result.article}
                    </span>
                  )}
                  {result.german}
                </p>
                <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#71717A]">
                  <span>{result.partOfSpeech}</span>
                  {result.article && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        Singular:{' '}
                        <span className="text-[#52525B]">
                          {result.englishSingular || result.english} —{' '}
                        </span>
                        <span className={`font-semibold ${getArticleColor(result.article)}`}>
                          {result.article}
                        </span>{' '}
                        <span className="font-semibold text-[#18181B]">{result.german}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Plural:{' '}
                        {result.englishPlural && (
                          <span className="text-[#52525B]">{result.englishPlural} — </span>
                        )}
                        <span className="font-mono font-semibold text-[#6D28D9]">
                          {result.plural || 'no plural'}
                        </span>
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>
                    {result.tone === 'formal'
                      ? 'Formal (Sie)'
                      : result.tone === 'informal'
                        ? 'Everyday (du)'
                        : 'Standard'}
                  </span>
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    speakGerman(result.article ? `${result.article} ${result.german}` : result.german)
                  }
                  aria-label="Listen to German translation"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E3DC] text-[#52525B] transition-colors hover:bg-[#F5F4F0] hover:text-[#18181B]"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      result.article ? `${result.article} ${result.german}` : result.german,
                      'main'
                    )
                  }
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#E5E3DC] bg-white px-3.5 py-2 text-xs font-medium text-[#3F3F46] transition-colors hover:bg-[#F5F4F0]"
                >
                  {copiedKey === 'main' ? (
                    <Check className="h-3.5 w-3.5 text-[#0F766E]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedKey === 'main' ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            {result.grammarNote && (
              <p className="mt-4 text-sm leading-relaxed text-[#3F3F46]">{result.grammarNote}</p>
            )}

            {result.exampleGerman && (
              <div className="mt-5 flex items-start justify-between gap-3 border-t border-[#F0EFEA] pt-4">
                <div>
                  <p className="text-xs font-medium text-[#71717A]">In a sentence</p>
                  <p className="mt-1 text-sm text-[#52525B]">{result.exampleEnglish}</p>
                  <p className="mt-0.5 text-base font-medium text-[#18181B]">
                    {result.exampleGerman}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => speakGerman(result.exampleGerman)}
                  aria-label="Listen to example sentence"
                  className="mt-4 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#A1A1AA] transition-colors hover:bg-[#F2F1EE] hover:text-[#18181B]"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>
            )}

            {result.alternatives.length > 0 && (
              <div className="mt-5 border-t border-[#F0EFEA] pt-4">
                <h2 className="text-xs font-medium text-[#71717A]">Other ways to say it</h2>
                <ul className="mt-2 divide-y divide-[#F0EFEA]">
                  {result.alternatives.map((alt, idx) => (
                    <li
                      key={`${alt.german}-${idx}`}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        {alt.context && (
                          <span className="mr-2 text-xs text-[#71717A]">{alt.context} —</span>
                        )}
                        <span className="font-medium text-[#18181B]">{alt.german}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => speakGerman(alt.german)}
                        aria-label={`Listen to ${alt.german}`}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#A1A1AA] hover:bg-[#F2F1EE] hover:text-[#18181B]"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {result.baseVerb && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0EFEA] pt-4">
                <p className="text-xs text-[#52525B]">
                  Related verb: <span className="font-mono font-medium text-[#18181B]">{result.baseVerb}</span>
                </p>
                <button
                  type="button"
                  disabled={isGeneratingVerb}
                  onClick={() => onCreateVerbSheet(result.baseVerb!)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#18181B] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#27272A] disabled:opacity-50"
                >
                  {isGeneratingVerb ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <BookOpen className="h-3.5 w-3.5" />
                  )}
                  Create verb sheet for {result.baseVerb}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Saved nouns list organized by Month (and Year) */}
      {savedNouns.length > 0 && (
        <section className="paper-card px-6 py-6 sm:px-9">
          <div className="flex items-baseline justify-between border-b border-[#EAE7DF] pb-3.5">
            <h2 className="font-sans text-sm font-semibold text-[#18181B]">
              Saved nouns with articles{' '}
              <span className="font-mono font-normal tabular-nums text-[#71717A]">
                ({savedNouns.length})
              </span>
            </h2>
            <span className="text-xs text-[#71717A]">
              <span className="text-[#1D4ED8]">der</span> · <span className="text-[#B91C1C]">die</span> · <span className="text-[#0F766E]">das</span>
            </span>
          </div>
          <GroupedTimelineList
            items={savedNouns}
            renderItems={(monthNouns) => (
              <ul className="divide-y divide-[#F3F1EC]">
                {monthNouns.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <span className="text-xs text-[#71717A]">Singular: </span>
                      <span className="text-[#52525B]">{item.english} — </span>
                      <span className={`font-semibold ${getArticleColor(item.article)}`}>
                        {item.article}
                      </span>{' '}
                      <span className="font-semibold text-[#18181B]">{item.noun}</span>
                      <span className="mx-2 text-[#D4D4D8]" aria-hidden="true">|</span>
                      <span className="text-xs text-[#71717A]">Plural: </span>
                      {item.englishPlural && (
                        <span className="text-[#52525B]">{item.englishPlural} — </span>
                      )}
                      <span className="font-semibold text-[#6D28D9]">
                        {item.plural || 'no plural'}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => speakGerman(`${item.article} ${item.noun}`)}
                        aria-label={`Listen to ${item.article} ${item.noun}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-[#A1A1AA] hover:bg-[#F2F1EE] hover:text-[#18181B]"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteNoun(item.id)}
                        aria-label={`Remove ${item.noun}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-[#A1A1AA] hover:bg-[#B91C1C]/5 hover:text-[#B91C1C]"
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
      )}

      {/* Saved translation search history organized by Month (and Year) */}
      {history.length > 0 && (
        <section className="paper-card px-6 py-6 sm:px-9">
          <div className="flex items-center justify-between border-b border-[#EAE7DF] pb-3.5">
            <h2 className="font-sans text-sm font-semibold text-[#18181B]">
              Saved searches{' '}
              <span className="font-mono font-normal tabular-nums text-[#71717A]">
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
            renderItems={(monthHistory) => (
              <ul className="divide-y divide-[#F3F1EC]">
                {monthHistory.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setText(item.result.english);
                        setTone(item.result.tone);
                        setResult(item.result);
                      }}
                      className="flex w-full items-baseline justify-between gap-4 py-2.5 text-left transition-colors hover:text-[#1D4ED8]"
                    >
                      <span className="truncate text-sm text-[#52525B]">{item.result.english}</span>
                      <span className="shrink-0 text-sm font-medium text-[#18181B]">
                        {item.result.article ? `${item.result.article} ` : ''}
                        {item.result.german}
                      </span>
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
