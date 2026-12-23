import { useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  Volume2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { ExampleSentence, GrammaticalGender, VerbEntry } from '../types';
import {
  buildFullGermanSentence,
  formatVerbToMarkdown,
  getGenderAccentClasses,
  speakGerman,
} from '../utils/formatters';
import {
  buildFutureExampleSentences,
  buildPastExampleSentences,
  buildVerbFullTensePack,
} from '../utils/tenses';

interface VerbSheetProps {
  verb: VerbEntry;
  onDelete: (id: string) => void;
  onAddExample: (verbId: string, example: ExampleSentence) => void;
  onDeleteExample: (verbId: string, exampleId: string) => void;
}

export function VerbSheet({ verb, onDelete, onAddExample, onDeleteExample }: VerbSheetProps) {
  const [copied, setCopied] = useState(false);
  const [selfTestMode, setSelfTestMode] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [showDraftNotes, setShowDraftNotes] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [tenseTab, setTenseTab] = useState<'present' | 'past' | 'future'>('present');

  const [newPronoun, setNewPronoun] = useState('Ich');
  const [newEnglish, setNewEnglish] = useState('');
  const [newVerbForm, setNewVerbForm] = useState(verb.conjugations[0]?.form.replace(' … ', ' ') ?? '');
  const [newArticle, setNewArticle] = useState<'der' | 'die' | 'das' | 'plural'>('der');
  const [newNoun, setNewNoun] = useState('');
  const [newPrefix, setNewPrefix] = useState(verb.separablePrefix ?? '');

  const handleCopyMarkdown = async () => {
    const md = formatVerbToMarkdown(verb, false);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleSpeak = (text: string) => {
    const ok = speakGerman(text);
    if (!ok) {
      setSpeechNotice('Audio playback is not available in this browser.');
      window.setTimeout(() => setSpeechNotice(null), 2600);
    }
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSubmitCustomExample = (e: FormEvent) => {
    e.preventDefault();
    if (!newEnglish.trim() || !newNoun.trim() || !newVerbForm.trim()) return;

    const cleanNoun = newNoun.trim();
    const capitalizedNoun = cleanNoun.charAt(0).toUpperCase() + cleanNoun.slice(1);
    const articleInSentence = newArticle === 'der' ? 'den' : 'die' === newArticle || newArticle === 'plural' ? 'die' : 'das';
    const baseArticle: 'der' | 'die' | 'das' = newArticle === 'plural' ? 'die' : newArticle;
    const prefix = newPrefix.trim();

    const created: ExampleSentence = {
      id: `custom-${Date.now()}`,
      pronoun: newPronoun,
      english: newEnglish.trim().endsWith('.') ? newEnglish.trim() : `${newEnglish.trim()}.`,
      germanBefore: `${newPronoun} ${newVerbForm.trim()}`,
      germanTarget: `${articleInSentence} ${capitalizedNoun}`,
      germanAfter: prefix ? `${prefix}.` : '.',
      baseArticle,
      noun: capitalizedNoun,
      gender: newArticle as GrammaticalGender,
      caseUsed: 'accusative',
      verbForm: newVerbForm.trim(),
      articleInSentence,
      isCustom: true,
    };

    onAddExample(verb.id, created);
    setNewEnglish('');
    setNewNoun('');
    setShowAddForm(false);
  };

  const handlePronounChange = (pronoun: string) => {
    setNewPronoun(pronoun);
    const lookupKey =
      pronoun === 'Ich'
        ? 'ich'
        : pronoun === 'Du'
          ? 'du'
          : pronoun === 'Wir'
            ? 'wir'
            : pronoun === 'Ihr'
              ? 'ihr'
              : 'er';
    const match = verb.conjugations.find((c) => c.pronoun.toLowerCase().startsWith(lookupKey));
    if (match) {
      const parts = match.form.split('…').map((s) => s.trim());
      setNewVerbForm(parts[0] || '');
      if (parts[1]) setNewPrefix(parts[1]);
    }
  };

  return (
    <article className="paper-card px-6 py-7 sm:px-9 sm:py-8">
      {/* Header row */}
      <header className="flex flex-col gap-4 border-b border-[#EAE8E1] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#18181B] sm:text-[2.25rem]">
            {verb.english}
          </h1>
          <div className="mt-1 flex items-center gap-2">
            <p className="text-lg font-medium text-[#52525B]">{verb.infinitive}</p>
            <button
              type="button"
              onClick={() => handleSpeak(verb.infinitive)}
              title="Hear German pronunciation"
              aria-label={`Listen to ${verb.infinitive}`}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#71717A] transition-colors hover:bg-[#F2F1EE] hover:text-[#18181B]"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          </div>

          {/* Zero-pill unboxed metadata */}
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#71717A]">
            <span>{verb.verbType}</span>
            <span aria-hidden="true">·</span>
            <span>
              Perfekt: <span className="font-mono text-[#3F3F46]">{verb.auxiliary} {verb.participle}</span>
            </span>
            {verb.simplePast && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Präteritum: <span className="font-mono text-[#3F3F46]">{verb.simplePast}</span>
                </span>
              </>
            )}
            {verb.separablePrefix && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Prefix: <span className="font-mono text-[#3F3F46]">{verb.separablePrefix}-</span>
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSelfTestMode((prev) => !prev);
              setRevealedIds({});
            }}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
              selfTestMode
                ? 'border-[#1D4ED8]/30 bg-[#1D4ED8]/5 text-[#1D4ED8]'
                : 'border-[#E5E3DC] bg-white text-[#3F3F46] hover:bg-[#F5F4F0]'
            }`}
          >
            {selfTestMode ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            {selfTestMode ? 'Show German' : 'Hide German'}
          </button>

          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#E5E3DC] bg-white px-3.5 py-2 text-xs font-medium text-[#3F3F46] transition-colors hover:bg-[#F5F4F0]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#0F766E]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>

          <button
            type="button"
            onClick={() => onDelete(verb.id)}
            aria-label={`Delete ${verb.infinitive}`}
            title="Remove verb from notebook"
            className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border border-[#E5E3DC] text-[#71717A] transition-colors hover:border-[#B91C1C]/30 hover:bg-[#B91C1C]/5 hover:text-[#B91C1C]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {speechNotice && (
        <p className="mt-3 text-xs text-[#71717A]">{speechNotice}</p>
      )}

      {/* Core 4-gender sentence list */}
      <section className="pt-6" aria-labelledby="sentences-heading">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="sentences-heading" className="font-sans text-sm font-semibold text-[#18181B]">
            Sentence examples
          </h2>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#71717A]">
            <span className="text-[#1D4ED8]">der masculine</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#B91C1C]">die feminine</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#0F766E]">das neuter</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#6D28D9]">die plural</span>
          </p>
        </div>

        <ol className="divide-y divide-[#F0EFEA]">
          {verb.examples.map((ex, idx) => {
            const accent = getGenderAccentClasses(ex.gender);
            const fullGerman = buildFullGermanSentence(ex);
            const isHidden = selfTestMode && !revealedIds[ex.id];
            const after = ex.germanAfter.trim();
            const needsSpaceBeforeAfter = after.length > 0 && !/^[.,!?;:]/.test(after);

            return (
              <li
                key={ex.id}
                className="group flex flex-col gap-2 py-4 first:pt-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
                  <span className="font-mono tabular-nums mt-0.5 w-5 shrink-0 text-sm text-[#A1A1AA]">
                    {idx + 1}.
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] text-[#52525B]">{ex.english}</p>

                    {isHidden ? (
                      <button
                        type="button"
                        onClick={() => toggleReveal(ex.id)}
                        className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-medium text-[#1D4ED8] hover:underline"
                      >
                        Reveal German sentence
                        <span className="text-xs font-normal text-[#71717A]">
                          ({ex.pronoun} · {accent.label})
                        </span>
                      </button>
                    ) : (
                      <p className="mt-1 text-[17px] leading-snug text-[#18181B]">
                        <span>{ex.germanBefore.trim()} </span>
                        <strong
                          className={`font-semibold underline decoration-2 underline-offset-4 ${accent.text} ${accent.underline}`}
                        >
                          {ex.germanTarget.trim()}
                        </strong>
                        {needsSpaceBeforeAfter ? ' ' : ''}
                        <span>{after}</span>
                        <span className="ml-2 text-sm text-[#71717A]">
                          (
                          <span className={`font-semibold ${accent.text}`}>
                            {ex.gender === 'plural' ? 'die' : ex.baseArticle}
                          </span>{' '}
                          {ex.noun}
                          {ex.gender === 'plural' ? ', plural' : ''})
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1 pl-8 sm:pl-0">
                  {!isHidden && (
                    <button
                      type="button"
                      onClick={() => handleSpeak(fullGerman)}
                      aria-label={`Listen to ${fullGerman}`}
                      title="Listen"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#A1A1AA] transition-colors hover:bg-[#F2F1EE] hover:text-[#18181B]"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  )}
                  {ex.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteExample(verb.id, ex.id)}
                      aria-label="Remove custom sentence"
                      title="Remove custom sentence"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#A1A1AA] transition-colors hover:bg-[#B91C1C]/5 hover:text-[#B91C1C]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        {/* Add custom example toggle */}
        <div className="mt-3 pt-2">
          {!showAddForm ? (
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] transition-colors hover:text-[#1D4ED8]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add your own example sentence
            </button>
          ) : (
            <form
              onSubmit={handleSubmitCustomExample}
              className="mt-2 rounded-lg bg-[#FAF9F7] p-4 ring-1 ring-[#E5E3DC]"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#52525B]" htmlFor="custom-english">
                    English sentence
                  </label>
                  <input
                    id="custom-english"
                    type="text"
                    required
                    value={newEnglish}
                    onChange={(e) => setNewEnglish(e.target.value)}
                    placeholder="e.g. I am opening the book."
                    className="w-full rounded-lg border border-[#E5E3DC] bg-white px-3 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#52525B]" htmlFor="custom-pronoun">
                      Subject
                    </label>
                    <select
                      id="custom-pronoun"
                      value={newPronoun}
                      onChange={(e) => handlePronounChange(e.target.value)}
                      className="w-full rounded-lg border border-[#E5E3DC] bg-white px-3 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:outline-none"
                    >
                      <option value="Ich">Ich</option>
                      <option value="Du">Du</option>
                      <option value="Er">Er</option>
                      <option value="Sie">Sie</option>
                      <option value="Wir">Wir</option>
                      <option value="Ihr">Ihr</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#52525B]" htmlFor="custom-verbform">
                      Verb form
                    </label>
                    <input
                      id="custom-verbform"
                      type="text"
                      required
                      value={newVerbForm}
                      onChange={(e) => setNewVerbForm(e.target.value)}
                      placeholder="öffne"
                      className="w-full rounded-lg border border-[#E5E3DC] bg-white px-3 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#52525B]" htmlFor="custom-article">
                      Noun gender
                    </label>
                    <select
                      id="custom-article"
                      value={newArticle}
                      onChange={(e) => setNewArticle(e.target.value as 'der' | 'die' | 'das' | 'plural')}
                      className="w-full rounded-lg border border-[#E5E3DC] bg-white px-3 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:outline-none"
                    >
                      <option value="der">der → den (masc.)</option>
                      <option value="die">die (fem.)</option>
                      <option value="das">das (neuter)</option>
                      <option value="plural">die (plural)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#52525B]" htmlFor="custom-noun">
                      German noun
                    </label>
                    <input
                      id="custom-noun"
                      type="text"
                      required
                      value={newNoun}
                      onChange={(e) => setNewNoun(e.target.value)}
                      placeholder="Buch"
                      className="w-full rounded-lg border border-[#E5E3DC] bg-white px-3 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#52525B]" htmlFor="custom-prefix">
                    Ending / separable prefix (optional)
                  </label>
                  <input
                    id="custom-prefix"
                    type="text"
                    value={newPrefix}
                    onChange={(e) => setNewPrefix(e.target.value)}
                    placeholder="e.g. vor"
                    className="w-full rounded-lg border border-[#E5E3DC] bg-white px-3 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>
              <div className="mt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="rounded-lg px-3 py-1.5 text-xs font-medium text-[#52525B] hover:bg-[#EAE8E1]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#18181B] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#27272A]"
                >
                  Add sentence
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Conjugation + Study Note split */}
      {(() => {
        const pack = buildVerbFullTensePack(verb);
        const pastExamples = buildPastExampleSentences(verb);
        const futureExamples = buildFutureExampleSentences(verb);

        return (
          <section className="mt-8 grid gap-8 border-t border-[#EAE8E1] pt-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-sans text-sm font-semibold text-[#18181B]">
                  {tenseTab === 'present'
                    ? 'Present tense & extra forms'
                    : tenseTab === 'past'
                      ? 'Past (Perfekt, Präteritum & Plusquamperfekt)'
                      : 'Future & Conditional (Futur I/II, Konjunktiv II)'}
                </h2>
                <div className="flex items-center gap-0.5 rounded-lg bg-[#EFECE6] p-0.5" role="group" aria-label="Conjugation tense">
                  {(['present', 'past', 'future'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTenseTab(t)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                        tenseTab === t
                          ? 'bg-white text-[#18181B] shadow-xs'
                          : 'text-[#52525B] hover:text-[#18181B]'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {tenseTab === 'present' && (
                <div className="space-y-4">
                  <table className="w-full text-left text-sm">
                    <tbody className="divide-y divide-[#F0EFEA]">
                      {verb.conjugations.map((row) => (
                        <tr key={row.pronoun}>
                          <td className="py-2 pr-4 font-mono text-xs text-[#71717A] whitespace-nowrap">
                            {row.pronoun}
                          </td>
                          <td className="py-2 font-mono font-medium text-[#18181B] whitespace-nowrap">
                            {row.form}
                          </td>
                          <td className="py-2 pl-3 text-right text-xs text-[#71717A]">
                            {row.stemChangeNote || ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="space-y-2 border-t border-[#F0EFEA] pt-3 text-xs">
                    <p className="text-[#52525B]">
                      <span className="font-semibold text-[#18181B]">Imperativ:</span>{' '}
                      <span className="font-mono">
                        du {pack.imperativ.du} · ihr {pack.imperativ.ihr} · Sie {pack.imperativ.sie}
                      </span>
                    </p>
                    <p className="text-[#52525B]">
                      <span className="font-semibold text-[#18181B]">Konjunktiv II (would):</span>{' '}
                      <span className="font-mono">
                        {pack.konjunktiv2Rows.map((r) => `${r.pronoun} ${r.form}`).join(' · ')}
                      </span>
                    </p>
                    <p className="text-[#52525B]">
                      <span className="font-semibold text-[#18181B]">Konjunktiv I:</span>{' '}
                      <span className="font-mono">{pack.konjunktiv1Third}</span>
                      <span className="mx-2 text-[#D4D4D8]">·</span>
                      <span className="font-semibold text-[#18181B]">Partizip I:</span>{' '}
                      <span className="font-mono">{pack.partizip1}</span>
                      <span className="mx-2 text-[#D4D4D8]">·</span>
                      <span className="font-semibold text-[#18181B]">Partizip II:</span>{' '}
                      <span className="font-mono">{pack.partizip2}</span>
                    </p>
                  </div>
                </div>
              )}

              {tenseTab === 'past' && (
                <div className="space-y-4">
                  <table className="w-full text-left text-sm">
                    <tbody className="divide-y divide-[#F0EFEA]">
                      {pack.perfektRows.map((row) => (
                        <tr key={row.pronoun}>
                          <td className="py-1.5 pr-3 text-xs text-[#71717A] whitespace-nowrap">
                            {row.englishPronoun}
                          </td>
                          <td className="py-1.5 pr-3 font-mono text-xs text-[#52525B] whitespace-nowrap">
                            {row.pronoun}
                          </td>
                          <td className="py-1.5 font-mono font-medium text-[#1D4ED8] whitespace-nowrap">
                            {row.form}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {verb.simplePast && (
                    <div className="border-t border-[#F0EFEA] pt-3">
                      <p className="text-xs font-medium text-[#71717A]">
                        Written past (Präteritum · <span className="font-mono text-[#0F766E]">{verb.simplePast}</span>)
                      </p>
                      <p className="mt-1 font-mono text-xs leading-relaxed text-[#3F3F46]">
                        {pack.praeteritumRows
                          .map((r) => `${r.pronoun} ${r.form}`)
                          .join(' · ')}
                      </p>
                    </div>
                  )}
                  <div className="border-t border-[#F0EFEA] pt-3">
                    <p className="text-xs font-medium text-[#71717A]">
                      Past perfect (Plusquamperfekt · had …)
                    </p>
                    <p className="mt-1 font-mono text-xs leading-relaxed text-[#3F3F46]">
                      {pack.plusquamperfektRows
                        .map((r) => `${r.pronoun} ${r.form}`)
                        .join(' · ')}
                    </p>
                  </div>
                </div>
              )}

              {tenseTab === 'future' && (
                <div className="space-y-4">
                  <table className="w-full text-left text-sm">
                    <tbody className="divide-y divide-[#F0EFEA]">
                      {pack.futur1Rows.map((row) => (
                        <tr key={row.pronoun}>
                          <td className="py-1.5 pr-3 text-xs text-[#71717A] whitespace-nowrap">
                            {row.englishPronoun} will
                          </td>
                          <td className="py-1.5 pr-3 font-mono text-xs text-[#52525B] whitespace-nowrap">
                            {row.pronoun}
                          </td>
                          <td className="py-1.5 font-mono font-medium text-[#6D28D9] whitespace-nowrap">
                            {row.form}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="border-t border-[#F0EFEA] pt-3">
                    <p className="text-xs font-medium text-[#71717A]">
                      Future perfect (Futur II · will have …)
                    </p>
                    <p className="mt-1 font-mono text-xs leading-relaxed text-[#3F3F46]">
                      {pack.futur2Rows.map((r) => `${r.pronoun} ${r.form}`).join(' · ')}
                    </p>
                  </div>
                  <div className="border-t border-[#F0EFEA] pt-3">
                    <p className="text-xs font-medium text-[#71717A]">
                      Konjunktiv II (would …)
                    </p>
                    <p className="mt-1 font-mono text-xs leading-relaxed text-[#3F3F46]">
                      {pack.konjunktiv2Rows.map((r) => `${r.pronoun} ${r.form}`).join(' · ')}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div>
              {tenseTab === 'present' ? (
                <>
                  <h2 className="mb-3 font-sans text-sm font-semibold text-[#18181B]">Grammar note</h2>
                  <p className="text-[15px] leading-relaxed text-[#3F3F46]">
                    {verb.note || 'Follows standard present-tense conjugation endings (-e, -st, -t, -en, -t, -en).'}
                  </p>

                  <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-[#F0EFEA] pt-4 text-sm">
                    <div>
                      <dt className="text-xs text-[#71717A]">Perfekt (spoken past)</dt>
                      <dd className="mt-0.5 font-mono text-[#18181B]">
                        {verb.auxiliary} {verb.participle}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#71717A]">Präteritum (written past)</dt>
                      <dd className="mt-0.5 font-mono text-[#18181B]">{verb.simplePast || '—'}</dd>
                    </div>
                  </dl>
                </>
              ) : (
                <>
                  <h2 className="mb-3 font-sans text-sm font-semibold text-[#18181B]">
                    {tenseTab === 'past'
                      ? 'Full sentences in past (Perfekt)'
                      : 'Full sentences in future (Futur I)'}
                  </h2>
                  <ol className="divide-y divide-[#F0EFEA]">
                    {(tenseTab === 'past' ? pastExamples : futureExamples).map((sent, idx) => (
                      <li key={`${tenseTab}-${idx}`} className="py-2.5 first:pt-0">
                        <p className="text-xs text-[#52525B]">{sent.english}</p>
                        <p className="mt-0.5 text-sm font-medium text-[#18181B]">{sent.german}</p>
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </div>
          </section>
        );
      })()}

      {/* Draft corrections section (shown for öffnen or any verb created from Check Draft) */}
      {verb.draftCorrections && verb.draftCorrections.length > 0 && (
        <section className="mt-8 border-t border-[#EAE8E1] pt-6">
          <button
            type="button"
            onClick={() => setShowDraftNotes((prev) => !prev)}
            className="flex w-full items-center justify-between text-left"
          >
            <h2 className="font-sans text-sm font-semibold text-[#18181B]">
              Fixes from your original draft ({verb.draftCorrections.length})
            </h2>
            {showDraftNotes ? (
              <ChevronUp className="h-4 w-4 text-[#71717A]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#71717A]" />
            )}
          </button>

          {showDraftNotes && (
            <ul className="mt-4 divide-y divide-[#F0EFEA]">
              {verb.draftCorrections.map((item, idx) => (
                <li key={`${item.original}-${idx}`} className="py-3 first:pt-1">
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
          )}
        </section>
      )}
    </article>
  );
}
