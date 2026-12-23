import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2, RefreshCw, RotateCcw, Volume2 } from 'lucide-react';
import type { ExampleSentence, ReadingExerciseItem, VerbEntry } from '../types';
import { buildFullGermanSentence, speakGerman } from '../utils/formatters';

const READING_SEEN_MAX = 500;

const READING_TOPICS = [
  { id: 'mixed', label: 'Mixed' },
  { id: 'daily life and routine', label: 'Daily life' },
  { id: 'food, drinks, and café', label: 'Food & café' },
  { id: 'home and family', label: 'Home' },
  { id: 'weather, city, and travel', label: 'Out & about' },
];

interface PracticeQuizProps {
  verbs: VerbEntry[];
  streak: number;
  totalCorrect: number;
  totalAnswered: number;
  recentTopics: string[];
  readingSeen: string[];
  onRecordResult: (isCorrect: boolean) => void;
  onRecordTopic: (topicId: string) => void;
  onUpdateReadingSeen: (items: string[]) => void;
  onClearReadingHistory: () => void;
}

type DrillMode = 'articles' | 'verbs';

interface QuizItem {
  key: string;
  verb: VerbEntry;
  example: ExampleSentence;
  answer: string;
  promptBefore: string;
  promptAfter: string;
  hint: string;
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildQuizDeck(verbs: VerbEntry[], mode: DrillMode): QuizItem[] {
  const items: QuizItem[] = [];
  for (const verb of verbs) {
    for (const ex of verb.examples) {
      if (mode === 'articles') {
        const target = ex.germanTarget.trim();
        const article = ex.articleInSentence.trim();
        const nounPart = target.startsWith(article + ' ')
          ? target.slice(article.length + 1)
          : ex.noun;
        items.push({
          key: `${verb.id}-${ex.id}-article`,
          verb,
          example: ex,
          answer: article.toLowerCase(),
          promptBefore: ex.germanBefore.trim(),
          promptAfter: `${nounPart}${ex.germanAfter.trim().startsWith('.') ? '' : ' '}${ex.germanAfter.trim()}`,
          hint: `${ex.gender === 'plural' ? 'die' : ex.baseArticle} ${ex.noun}${ex.gender === 'plural' ? ' (plural)' : ''} · ${ex.caseUsed}`,
        });
      } else {
        const before = ex.germanBefore.trim();
        const form = ex.verbForm.trim();
        const idx = before.toLowerCase().indexOf(form.toLowerCase());
        if (idx === -1) continue;
        const left = before.slice(0, idx).trim();
        const right = before.slice(idx + form.length).trim();
        const afterTarget = ex.germanAfter.trim();
        items.push({
          key: `${verb.id}-${ex.id}-verb`,
          verb,
          example: ex,
          answer: form.toLowerCase(),
          promptBefore: left,
          promptAfter: `${right ? right + ' ' : ''}${ex.germanTarget.trim()}${afterTarget.startsWith('.') ? '' : ' '}${afterTarget}`,
          hint: `infinitive: ${verb.infinitive} (${verb.english})`,
        });
      }
    }
  }
  return shuffle(items);
}

export function PracticeQuiz({
  verbs,
  streak,
  totalCorrect,
  totalAnswered,
  recentTopics,
  readingSeen,
  onRecordResult,
  onRecordTopic,
  onUpdateReadingSeen,
  onClearReadingHistory,
}: PracticeQuizProps) {
  const [mode, setMode] = useState<DrillMode>('articles');
  const [seed, setSeed] = useState(0);
  const [index, setIndex] = useState(0);
  const [typedVerb, setTypedVerb] = useState('');
  const [selectedArticle, setSelectedArticle] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);

  // Beginner German reading practice state
  const [readingTopic, setReadingTopic] = useState<string>('mixed');
  const [readingItems, setReadingItems] = useState<ReadingExerciseItem[]>([]);
  const [readingLoading, setReadingLoading] = useState(false);
  const [readingError, setReadingError] = useState<string | null>(null);
  const [revealedReading, setRevealedReading] = useState<Record<string, boolean>>({});
  const [hasLoadedReading, setHasLoadedReading] = useState(false);

  const seenCount = readingSeen.length;

  const recordTopicSearch = (topicId: string) => {
    onRecordTopic(topicId);
  };

  const generateReadingSet = useCallback(
    async (topicToUse: string, previousSentences: string[] = []) => {
      setReadingLoading(true);
      setReadingError(null);
      try {
        const combinedAvoid = Array.from(new Set([...readingSeen, ...previousSentences])).slice(
          -READING_SEEN_MAX
        );

        const res = await fetch('/api/reading/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: topicToUse,
            avoid: combinedAvoid,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Could not load reading sentences.');
        }
        const items = Array.isArray(data.sentences)
          ? (data.sentences as ReadingExerciseItem[])
          : [];
        setReadingItems(items);
        setRevealedReading({});
        if (items.length > 0) {
          const updatedSeen = Array.from(
            new Set([...combinedAvoid, ...items.map((item) => item.german)])
          ).slice(-READING_SEEN_MAX);
          onUpdateReadingSeen(updatedSeen);
        }
      } catch (err) {
        setReadingError(
          err instanceof Error ? err.message : 'Unable to load reading sentences right now.'
        );
      } finally {
        setReadingLoading(false);
        setHasLoadedReading(true);
      }
    },
    [readingSeen, onUpdateReadingSeen]
  );

  useEffect(() => {
    if (!hasLoadedReading) {
      void generateReadingSet('mixed');
    }
  }, [hasLoadedReading, generateReadingSet]);

  const deck = useMemo(() => buildQuizDeck(verbs, mode), [verbs, mode, seed]);
  const current = deck[index];

  const handleSwitchMode = (nextMode: DrillMode) => {
    setMode(nextMode);
    setIndex(0);
    setTypedVerb('');
    setSelectedArticle(null);
    setFeedback(null);
    setSeed((s) => s + 1);
  };

  const handleRestart = () => {
    setIndex(0);
    setTypedVerb('');
    setSelectedArticle(null);
    setFeedback(null);
    setSeed((s) => s + 1);
  };

  const handleArticlePick = (choice: string) => {
    if (!current || feedback) return;
    setSelectedArticle(choice);
    const isCorrect = choice.toLowerCase() === current.answer;
    setFeedback(isCorrect ? 'correct' : 'wrong');
    onRecordResult(isCorrect);
  };

  const handleVerbSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!current || feedback || !typedVerb.trim()) return;
    const isCorrect = typedVerb.trim().toLowerCase() === current.answer;
    setFeedback(isCorrect ? 'correct' : 'wrong');
    onRecordResult(isCorrect);
  };

  const handleNext = () => {
    if (index + 1 >= deck.length) {
      handleRestart();
      return;
    }
    setIndex((i) => i + 1);
    setTypedVerb('');
    setSelectedArticle(null);
    setFeedback(null);
  };

  const articleOptions = ['den', 'die', 'das', 'dem', 'der'].filter((a) => {
    if (!current) return false;
    if (current.answer === 'den' || current.answer === 'die' || current.answer === 'das') {
      return a === 'den' || a === 'die' || a === 'das' || a === 'der';
    }
    return true;
  });

  const allReadingRevealed =
    readingItems.length > 0 && readingItems.every((item) => Boolean(revealedReading[item.id]));

  const toggleAllReading = () => {
    if (allReadingRevealed) {
      setRevealedReading({});
    } else {
      const next: Record<string, boolean> = {};
      for (const item of readingItems) next[item.id] = true;
      setRevealedReading(next);
    }
  };

  const renderReadingSection = () => (
    <section
      aria-labelledby="reading-practice-heading"
      className="paper-card mt-10 px-6 py-7 sm:px-9"
    >
      <div className="flex flex-col gap-4 border-b border-[#EAE8E1] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#0F766E]">
            Beginner · Level A1
          </p>
          <h2
            id="reading-practice-heading"
            className="mt-1 font-display text-2xl font-semibold tracking-tight text-[#18181B] sm:text-3xl"
          >
            Random German reading practice
          </h2>
          <p className="mt-1 text-sm text-[#52525B]">
            Read short beginner sentences pulled from real German sentences on the web, then reveal the English meaning.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {readingItems.length > 0 && (
            <button
              type="button"
              onClick={toggleAllReading}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#E5E3DC] bg-white px-3.5 py-2 text-xs font-medium text-[#3F3F46] transition-colors hover:bg-[#F5F4F0]"
            >
              {allReadingRevealed ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              {allReadingRevealed ? 'Hide all' : 'Reveal all'}
            </button>
          )}
          <button
            type="button"
            disabled={readingLoading}
            onClick={() =>
              void generateReadingSet(
                readingTopic,
                readingItems.map((item) => item.german)
              )
            }
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50"
          >
            {readingLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {readingLoading ? 'Generating…' : 'New sentences'}
          </button>
        </div>
      </div>

      {/* Topic picker */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5" role="group" aria-label="Reading topic">
        {READING_TOPICS.map((t) => {
          const isActive = readingTopic === t.id;
          return (
            <button
              key={t.id}
              type="button"
              disabled={readingLoading}
              onClick={() => {
                setReadingTopic(t.id);
                recordTopicSearch(t.id);
                void generateReadingSet(t.id, readingItems.map((item) => item.german));
              }}
              className={`whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
                isActive
                  ? 'border-[#18181B] bg-[#18181B] text-white'
                  : 'border-[#E5E3DC] bg-[#FAF9F7] text-[#52525B] hover:border-[#D4D4D8] hover:text-[#18181B]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {(recentTopics.length > 0 || seenCount > 0) && (
        <details className="mt-3 border-t border-[#F1EFE9] pt-2.5 text-xs text-[#71717A]">
          <summary className="cursor-pointer select-none font-medium text-[#52525B] transition-colors hover:text-[#18181B]">
            Reading history <span className="font-mono tabular-nums text-[#71717A]">({seenCount})</span>
          </summary>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 pl-4">
            <span>{seenCount} unique reading sentences seen</span>
            {recentTopics.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Topics:{' '}
                  {recentTopics
                    .map((id) => READING_TOPICS.find((t) => t.id === id)?.label ?? id)
                    .join(', ')}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onClearReadingHistory}
              className="text-[#A1A1AA] transition-colors hover:text-[#B91C1C]"
            >
              Clear
            </button>
          </div>
        </details>
      )}

      {readingError && (
        <p className="mt-4 text-sm text-[#B91C1C]" role="alert">
          {readingError}
        </p>
      )}

      {readingLoading && readingItems.length === 0 ? (
        <div className="mt-6 space-y-4" aria-busy="true">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-16 animate-pulse rounded-lg bg-[#F4F3EF]" />
          ))}
        </div>
      ) : readingItems.length === 0 ? (
        <p className="mt-6 py-6 text-center text-sm text-[#71717A]">
          Click <strong>New sentences</strong> to generate beginner German reading practice.
        </p>
      ) : (
        <ol className={`mt-5 divide-y divide-[#F0EFEA] ${readingLoading ? 'opacity-60' : ''}`}>
          {readingItems.map((item, idx) => {
            const isRevealed = Boolean(revealedReading[item.id]);
            return (
              <li key={item.id} className="py-5 first:pt-2 last:pb-1">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <span className="mt-1 w-5 shrink-0 font-mono text-sm tabular-nums text-[#A1A1AA]">
                      {idx + 1}.
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-xl leading-snug text-[#18181B] sm:text-2xl">
                        {item.german}
                      </p>
                      <p className="mt-1 text-xs text-[#71717A]">
                        <span>{item.topic}</span>
                        {item.sourceUrl && item.sourceLabel && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <a
                              href={item.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:text-[#18181B] hover:underline"
                            >
                              {item.sourceLabel}
                            </a>
                          </>
                        )}
                        <span aria-hidden="true"> · </span>
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedReading((prev) => ({
                              ...prev,
                              [item.id]: !prev[item.id],
                            }))
                          }
                          className="font-medium text-[#1D4ED8] hover:underline"
                        >
                          {isRevealed ? 'Hide translation' : 'Reveal translation'}
                        </button>
                      </p>

                      {isRevealed && (
                        <div className="mt-3 space-y-1.5 border-t border-[#F1EFE9] pt-2.5">
                          <p className="text-[15px] font-medium text-[#3F3F46]">{item.english}</p>
                          {item.vocab && item.vocab.length > 0 && (
                            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#71717A]">
                              <span className="font-medium text-[#52525B]">Words:</span>
                              {item.vocab.map((v, vi) => (
                                <span key={`${v.word}-${vi}`}>
                                  <span className="font-mono text-[#18181B]">{v.word}</span>{' '}
                                  ({v.meaning})
                                  {vi < (item.vocab?.length ?? 0) - 1 ? ',' : ''}
                                </span>
                              ))}
                            </p>
                          )}
                          {item.tip && <p className="text-xs text-[#71717A]">{item.tip}</p>}
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => speakGerman(item.german)}
                    aria-label={`Listen to ${item.german}`}
                    title="Listen in German"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#A1A1AA] transition-colors hover:bg-[#F2F1EE] hover:text-[#18181B]"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );

  if (deck.length === 0) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="paper-card px-6 py-12 text-center">
          <h1 className="font-display text-2xl font-semibold text-[#18181B]">
            No sentences to practice yet
          </h1>
          <p className="mt-2 text-sm text-[#52525B]">
            Add at least one verb in the Notebook tab to start practicing conjugations and articles.
          </p>
        </div>
        {renderReadingSection()}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Header & mode switch */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#18181B]">
            Practice drill
          </h1>
          <p className="mt-1 text-sm text-[#52525B]">
            Testing sentences drawn directly from your {verbs.length} saved verb sheets.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#EFECE6] p-1">
          <button
            type="button"
            onClick={() => handleSwitchMode('articles')}
            className={`whitespace-nowrap shrink-0 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              mode === 'articles'
                ? 'bg-white text-[#18181B] shadow-xs'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            Articles (den / die / das)
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode('verbs')}
            className={`whitespace-nowrap shrink-0 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              mode === 'verbs'
                ? 'bg-white text-[#18181B] shadow-xs'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            Verb conjugation
          </button>
        </div>
      </div>

      {/* Main question card */}
      <div className="paper-card px-6 py-8 sm:px-10 sm:py-10">
        <div className="flex items-center justify-between border-b border-[#F0EFEA] pb-4 text-xs text-[#71717A]">
          <span className="font-mono tabular-nums">
            Question {index + 1} of {deck.length}
          </span>
          <div className="flex items-center gap-3">
            <span className="font-mono tabular-nums">
              Streak: <strong className="text-[#18181B]">{streak}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Score: <strong className="text-[#18181B]">{totalCorrect}/{totalAnswered}</strong>
            </span>
          </div>
        </div>

        <div className="pt-8">
          <p className="text-base text-[#52525B]">{current.example.english}</p>

          <p className="mt-4 font-display text-2xl leading-snug text-[#18181B] sm:text-3xl">
            {current.promptBefore}{' '}
            <span className="inline-block min-w-[3.5rem] border-b-2 border-[#1D4ED8] px-2 text-center font-mono text-xl font-semibold text-[#1D4ED8] sm:text-2xl">
              {feedback
                ? current.answer
                : mode === 'articles'
                  ? selectedArticle || '___'
                  : '___'}
            </span>{' '}
            {current.promptAfter}
          </p>

          <p className="mt-3 text-xs text-[#71717A]">Hint: {current.hint}</p>

          {mode === 'articles' ? (
            <div className="mt-8 flex flex-wrap gap-2.5">
              {articleOptions.map((option) => {
                const isAnswer = option === current.answer;
                const isPicked = option === selectedArticle;
                let styleClass =
                  'border-[#E5E3DC] bg-white text-[#18181B] hover:border-[#1D4ED8] hover:text-[#1D4ED8]';
                if (feedback) {
                  if (isAnswer) {
                    styleClass = 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E]';
                  } else if (isPicked && !isAnswer) {
                    styleClass = 'border-[#B91C1C] bg-[#B91C1C]/10 text-[#B91C1C]';
                  } else {
                    styleClass = 'border-[#E5E3DC] bg-[#FAF9F7] text-[#A1A1AA]';
                  }
                }

                return (
                  <button
                    key={option}
                    type="button"
                    disabled={Boolean(feedback)}
                    onClick={() => handleArticlePick(option)}
                    className={`min-w-[76px] rounded-lg border px-5 py-2.5 font-mono text-base font-medium transition-colors ${styleClass}`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          ) : (
            <form onSubmit={handleVerbSubmit} className="mt-8 flex max-w-md items-center gap-2.5">
              <label htmlFor="quiz-verb-input" className="sr-only">
                Conjugated verb form
              </label>
              <input
                id="quiz-verb-input"
                type="text"
                autoComplete="off"
                disabled={Boolean(feedback)}
                value={typedVerb}
                onChange={(e) => setTypedVerb(e.target.value)}
                placeholder={`Type form of ${current.verb.infinitive}…`}
                className="flex-1 rounded-lg border border-[#E5E3DC] bg-[#FAF9F7] px-4 py-2.5 font-mono text-base text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none disabled:opacity-70"
              />
              <button
                type="submit"
                disabled={Boolean(feedback) || !typedVerb.trim()}
                className="whitespace-nowrap shrink-0 rounded-lg bg-[#18181B] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#27272A] disabled:opacity-50"
              >
                Check
              </button>
            </form>
          )}

          {feedback && (
            <div className="mt-7 flex flex-col gap-4 border-t border-[#F0EFEA] pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p
                  className={`text-sm font-semibold ${
                    feedback === 'correct' ? 'text-[#0F766E]' : 'text-[#B91C1C]'
                  }`}
                >
                  {feedback === 'correct'
                    ? 'Correct.'
                    : `Not quite — the correct answer is "${current.answer}".`}
                </p>
                <div className="mt-1 flex items-center gap-2 text-sm text-[#52525B]">
                  <span>{buildFullGermanSentence(current.example)}</span>
                  <button
                    type="button"
                    onClick={() => speakGerman(buildFullGermanSentence(current.example))}
                    aria-label="Listen to complete sentence"
                    className="inline-flex h-6 w-6 items-center justify-center rounded text-[#71717A] hover:bg-[#F2F1EE] hover:text-[#18181B]"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF]"
              >
                {index + 1 >= deck.length ? 'Shuffle again' : 'Next sentence'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleRestart}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#71717A] transition-colors hover:text-[#18181B]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reshuffle deck
        </button>
      </div>

      {renderReadingSection()}
    </div>
  );
}
