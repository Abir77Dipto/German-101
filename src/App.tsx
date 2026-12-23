import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Loader2, Plus, Search } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AppView,
  DraftCheckResult,
  DraftHistoryItem,
  ExampleSentence,
  LocationalEntry,
  NonConcreteEntry,
  SavedNounEntry,
  SavedPhraseEntry,
  TranslationHistoryItem,
  TranslationResult,
  VerbEntry,
} from './types';
import {
  loadStringList,
  normalizeSearchKey,
  saveStringList,
  upsertUniqueSearch,
} from './utils/searchHistory';
import { SEED_VERBS } from './data/seedVerbs';
import { SEED_LOCATIONAL, SEED_NON_CONCRETE } from './data/seedStudyData';
import { VerbSheet } from './components/VerbSheet';
import { TranslatorPanel } from './components/TranslatorPanel';
import { PhrasesPanel } from './components/PhrasesPanel';
import { LocationalPanel } from './components/LocationalPanel';
import { NonConcretePanel } from './components/NonConcretePanel';
import { DraftChecker } from './components/DraftChecker';
import { PracticeQuiz } from './components/PracticeQuiz';
import { ExportPanel } from './components/ExportPanel';
import { GroupedTimelineList } from './components/GroupedTimelineList';
import { SavedSearchesDrawer } from './components/SavedSearchesDrawer';
import { SignedOutLanding } from './components/SignedOutLanding';
import { AccountMenu } from './components/AccountMenu';
import { ConfirmModal } from './components/ConfirmModal';
import { googleSignIn, initAuth, logout, switchGoogleAccount } from './lib/googleAuth';
import { sortByCreatedDesc } from './utils/dateGrouping';
import {
  clearDraftsInCloud,
  clearTranslationsInCloud,
  deleteDraftFromCloud,
  deleteLocationalFromCloud,
  deleteNonConcreteFromCloud,
  deleteNounFromCloud,
  deletePhraseFromCloud,
  deleteVerbFromCloud,
  getDraftDocId,
  getTranslationDocId,
  initializeUserWorkspace,
  loadUserWorkspace,
  resetVerbsInCloud,
  saveLocationalBatchToCloud,
  saveNonConcreteToCloud,
  saveNounToCloud,
  savePhraseToCloud,
  saveVerbToCloud,
  seedLocationalInCloud,
  seedNonConcreteInCloud,
  updateSearchesInCloud,
  updateStatsInCloud,
  updateVerbExamplesInCloud,
  upsertDraftToCloud,
  upsertTranslationToCloud,
} from './lib/firestoreStore';

const STORAGE_KEY = 'verbenheft.verbs.v1';
const STATS_KEY = 'verbenheft.stats.v1';
const NOUNS_STORAGE_KEY = 'verbenheft.nouns.v1';
const PHRASES_STORAGE_KEY = 'verbenheft.phrases.v1';
const LOCATIONAL_STORAGE_KEY = 'verbenheft.locational.v1';
const NON_CONCRETE_STORAGE_KEY = 'verbenheft.nonconcrete.v1';
const TRANSLATIONS_KEY = 'verbenheft.translations.v1';
const VERB_SEARCHES_KEY = 'verbenheft.search.notebook.v1';
const PHRASE_SEARCHES_KEY = 'verbenheft.search.phrases.v1';
const LOCATIONAL_SEARCHES_KEY = 'verbenheft.search.locational.v1';
const NON_CONCRETE_SEARCHES_KEY = 'verbenheft.search.nonconcrete.v1';
const PRACTICE_SEARCHES_KEY = 'verbenheft.search.practice.v1';
const READING_SEEN_KEY = 'verbenheft.readingSeen.v1';
const DRAFT_HISTORY_KEY = 'verbenheft.history.drafts.v1';

const QUICK_SUGGESTIONS = ['trinken', 'lesen', 'einkaufen', 'aufräumen', 'nehmen'];

interface QuizStats {
  streak: number;
  totalCorrect: number;
  totalAnswered: number;
}

function loadJsonArray<T>(key: string, fallback: T[] = []): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function loadStats(): QuizStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { streak: 0, totalCorrect: 0, totalAnswered: 0 };
    const parsed = JSON.parse(raw);
    return {
      streak: Number(parsed.streak) || 0,
      totalCorrect: Number(parsed.totalCorrect) || 0,
      totalAnswered: Number(parsed.totalAnswered) || 0,
    };
  } catch {
    return { streak: 0, totalCorrect: 0, totalAnswered: 0 };
  }
}

function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [verbs, setVerbs] = useState<VerbEntry[]>(() => {
    const list = loadJsonArray<VerbEntry>(STORAGE_KEY);
    return list.length > 0 ? list : SEED_VERBS;
  });
  const [nouns, setNouns] = useState<SavedNounEntry[]>(() => loadJsonArray(NOUNS_STORAGE_KEY));
  const [phrases, setPhrases] = useState<SavedPhraseEntry[]>(() => loadJsonArray(PHRASES_STORAGE_KEY));
  const [locational, setLocational] = useState<LocationalEntry[]>(() => {
    const list = loadJsonArray<LocationalEntry>(LOCATIONAL_STORAGE_KEY);
    return list.length > 0 ? list : SEED_LOCATIONAL;
  });
  const [nonConcrete, setNonConcrete] = useState<NonConcreteEntry[]>(() => {
    const list = loadJsonArray<NonConcreteEntry>(NON_CONCRETE_STORAGE_KEY);
    return list.length > 0 ? list : SEED_NON_CONCRETE;
  });
  const [translations, setTranslations] = useState<TranslationHistoryItem[]>(() =>
    loadJsonArray(TRANSLATIONS_KEY)
  );
  const [drafts, setDrafts] = useState<DraftHistoryItem[]>(() => loadJsonArray(DRAFT_HISTORY_KEY));
  const [verbSearches, setVerbSearches] = useState<string[]>(() => loadStringList(VERB_SEARCHES_KEY));
  const [phraseSearches, setPhraseSearches] = useState<string[]>(() =>
    loadStringList(PHRASE_SEARCHES_KEY)
  );
  const [locationalSearches, setLocationalSearches] = useState<string[]>(() =>
    loadStringList(LOCATIONAL_SEARCHES_KEY)
  );
  const [nonConcreteSearches, setNonConcreteSearches] = useState<string[]>(() =>
    loadStringList(NON_CONCRETE_SEARCHES_KEY)
  );
  const [practiceTopics, setPracticeTopics] = useState<string[]>(() =>
    loadStringList(PRACTICE_SEARCHES_KEY)
  );
  const [readingSeen, setReadingSeen] = useState<string[]>(() =>
    loadStringList(READING_SEEN_KEY).slice(-500)
  );
  const [stats, setStats] = useState<QuizStats>(loadStats);

  const cloudUidRef = useRef<string | null>(null);
  const verbsRef = useRef(verbs);
  const nounsRef = useRef(nouns);
  const phrasesRef = useRef(phrases);
  const locationalRef = useRef(locational);
  const nonConcreteRef = useRef(nonConcrete);
  verbsRef.current = verbs;
  nounsRef.current = nouns;
  phrasesRef.current = phrases;
  locationalRef.current = locational;
  nonConcreteRef.current = nonConcrete;
  const [view, setView] = useState<AppView>('notebook');
  const [selectedId, setSelectedId] = useState<string>(() => {
    const list = loadJsonArray<VerbEntry>(STORAGE_KEY);
    return (list[0] ?? SEED_VERBS[0])?.id ?? '';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [verbInput, setVerbInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => initAuth((signedInUser) => {
    setUser(signedInUser);
    setIsCheckingAuth(false);
  }), []);

  useEffect(() => saveJson(STORAGE_KEY, verbs), [verbs]);
  useEffect(() => saveJson(NOUNS_STORAGE_KEY, nouns), [nouns]);
  useEffect(() => saveJson(PHRASES_STORAGE_KEY, phrases), [phrases]);
  useEffect(() => saveJson(LOCATIONAL_STORAGE_KEY, locational), [locational]);
  useEffect(() => saveJson(NON_CONCRETE_STORAGE_KEY, nonConcrete), [nonConcrete]);
  useEffect(() => saveJson(TRANSLATIONS_KEY, translations), [translations]);
  useEffect(() => saveJson(DRAFT_HISTORY_KEY, drafts), [drafts]);
  useEffect(() => saveJson(STATS_KEY, stats), [stats]);
  useEffect(() => saveStringList(VERB_SEARCHES_KEY, verbSearches), [verbSearches]);
  useEffect(() => saveStringList(PHRASE_SEARCHES_KEY, phraseSearches), [phraseSearches]);
  useEffect(() => saveStringList(LOCATIONAL_SEARCHES_KEY, locationalSearches), [locationalSearches]);
  useEffect(() => saveStringList(NON_CONCRETE_SEARCHES_KEY, nonConcreteSearches), [nonConcreteSearches]);
  useEffect(() => saveStringList(PRACTICE_SEARCHES_KEY, practiceTopics), [practiceTopics]);
  useEffect(() => saveStringList(READING_SEEN_KEY, readingSeen.slice(-500)), [readingSeen]);

  // Hydrate user's cloud data once per sign-in
  useEffect(() => {
    if (!user?.uid) {
      cloudUidRef.current = null;
      return;
    }

    let cancelled = false;
    const uid = user.uid;

    const hydrate = async () => {
      try {
        const ws = await loadUserWorkspace(uid);
        if (cancelled) return;

        if (!ws.exists) {
          await initializeUserWorkspace(uid, {
            stats,
            searches: {
              verbSearches,
              phraseSearches,
              practiceTopics,
              readingSeen: readingSeen.slice(-500),
              locationalSearches,
              nonConcreteSearches,
            },
            verbs,
            nouns,
            phrases,
            locational,
            nonConcrete,
            translations,
            drafts,
          });
          if (cancelled) return;
          cloudUidRef.current = uid;
          setToast('Cloud backup enabled for your account.');
          return;
        }

        // Seed the two new tabs at most once per account so deleting all entries never resurrects them
        const extraSeedKey = `verbenheft.extraSeeded.v1.${uid}`;
        const alreadySeededExtra = (() => {
          try {
            return localStorage.getItem(extraSeedKey) === '1';
          } catch {
            return true;
          }
        })();

        let nextLoc = ws.locational;
        if (nextLoc.length === 0 && !alreadySeededExtra) {
          nextLoc = SEED_LOCATIONAL;
          void seedLocationalInCloud(uid, SEED_LOCATIONAL).catch((e) => console.error(e));
        }

        let nextNc = ws.nonConcrete;
        if (nextNc.length === 0 && !alreadySeededExtra) {
          nextNc = SEED_NON_CONCRETE;
          void seedNonConcreteInCloud(uid, SEED_NON_CONCRETE).catch((e) => console.error(e));
        }

        if (!alreadySeededExtra) {
          try {
            localStorage.setItem(extraSeedKey, '1');
          } catch {
            // ignore quota errors
          }
        }

        setStats(ws.stats);
        setVerbSearches(ws.searches.verbSearches);
        setPhraseSearches(ws.searches.phraseSearches);
        setPracticeTopics(ws.searches.practiceTopics);
        setReadingSeen(ws.searches.readingSeen);
        setLocationalSearches(ws.searches.locationalSearches);
        setNonConcreteSearches(ws.searches.nonConcreteSearches);
        setVerbs(ws.verbs.length > 0 ? ws.verbs : SEED_VERBS);
        setSelectedId((ws.verbs[0] ?? SEED_VERBS[0])?.id ?? '');
        setNouns(ws.nouns);
        setPhrases(ws.phrases);
        setLocational(nextLoc);
        setNonConcrete(nextNc);
        setTranslations(ws.translations);
        setDrafts(ws.drafts);

        cloudUidRef.current = uid;
      } catch (err) {
        console.error('Could not load Firestore workspace:', err);
        setToast('Could not reach cloud storage right now — using local copy.');
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
    // Intentionally keyed only to user.uid so loading runs once per signed-in account
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleLogin = async (keepSignedIn = true) => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const signedIn = await googleSignIn(keepSignedIn);
      setUser(signedIn);
    } catch (err) {
      console.error('Google sign-in error:', err);
      setAuthNotice('Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSwitchAccount = async () => {
    setIsLoggingIn(true);
    try {
      const switched = await switchGoogleAccount();
      setUser(switched);
      setToast(`Signed in as ${switched.email || switched.displayName || 'your account'}.`);
    } catch (err) {
      console.error('Account switch error:', err);
      setToast('Account switch was cancelled or blocked.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    cloudUidRef.current = null;
    setUser(null);
    setAuthNotice(null);
    setVerbs(SEED_VERBS);
    setSelectedId(SEED_VERBS[0]?.id ?? '');
    setNouns([]);
    setPhrases([]);
    setLocational(SEED_LOCATIONAL);
    setNonConcrete(SEED_NON_CONCRETE);
    setTranslations([]);
    setDrafts([]);
    setVerbSearches([]);
    setPhraseSearches([]);
    setLocationalSearches([]);
    setNonConcreteSearches([]);
    setPracticeTopics([]);
    setReadingSeen([]);
    setStats({ streak: 0, totalCorrect: 0, totalAnswered: 0 });
  };

  const handleSaveNounFromTranslation = (result: TranslationResult) => {
    if (!result.article || !result.german) return;
    const nounText = result.german.trim();
    const article = result.article.trim().toLowerCase();
    if (
      nounsRef.current.some(
        (n) => n.noun.toLowerCase() === nounText.toLowerCase() && n.article === article
      )
    ) {
      return;
    }

    const entry: SavedNounEntry = {
      id: `noun-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      english: (result.englishSingular || result.english).trim(),
      englishPlural: result.englishPlural?.trim() || undefined,
      article,
      noun: nounText,
      plural: result.plural?.trim() || 'no plural',
      exampleGerman: result.exampleGerman?.trim() || undefined,
      exampleEnglish: result.exampleEnglish?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    const next = sortByCreatedDesc([entry, ...nounsRef.current]);
    nounsRef.current = next;
    setNouns(next);
    if (cloudUidRef.current) {
      void saveNounToCloud(cloudUidRef.current, entry).catch((e) => console.error(e));
    }
  };

  const handleSavePhraseFromTranslation = (result: TranslationResult) => {
    if (!result.german || !result.english) return;
    const germanText = result.german.trim();
    const englishText = result.english.trim();
    if (
      phrasesRef.current.some(
        (p) =>
          p.german.toLowerCase() === germanText.toLowerCase() &&
          p.english.toLowerCase() === englishText.toLowerCase()
      )
    ) {
      return;
    }

    const entry: SavedPhraseEntry = {
      id: `phr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      english: englishText,
      german: germanText,
      tone: result.tone,
      grammarNote: result.grammarNote?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    const next = sortByCreatedDesc([entry, ...phrasesRef.current]);
    phrasesRef.current = next;
    setPhrases(next);
    if (cloudUidRef.current) {
      void savePhraseToCloud(cloudUidRef.current, entry).catch((e) => console.error(e));
    }
    setToast('Saved to Phrases tab.');
  };

  const filteredVerbs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return verbs;
    return verbs.filter(
      (v) =>
        v.infinitive.toLowerCase().includes(q) ||
        v.english.toLowerCase().includes(q) ||
        v.verbType.toLowerCase().includes(q)
    );
  }, [verbs, searchQuery]);

  const activeVerb = useMemo(
    () => verbs.find((v) => v.id === selectedId) ?? verbs[0] ?? null,
    [verbs, selectedId]
  );

  const recordVerbSearch = (term: string) => {
    setVerbSearches((prev) => {
      const next = upsertUniqueSearch(prev, term);
      if (cloudUidRef.current) {
        void updateSearchesInCloud(cloudUidRef.current, { verbSearches: next }).catch((e) =>
          console.error(e)
        );
      }
      return next;
    });
  };

  const generateVerb = async (rawVerb: string) => {
    const cleaned = rawVerb.trim();
    if (!cleaned || isGenerating) return;

    recordVerbSearch(cleaned);

    const existing = verbs.find(
      (v) =>
        v.infinitive.toLowerCase() === cleaned.toLowerCase() ||
        v.english.toLowerCase() === cleaned.toLowerCase()
    );
    if (existing) {
      setSelectedId(existing.id);
      setView('notebook');
      setVerbInput('');
      setGenError(null);
      setToast(`Opened existing sheet for “${existing.infinitive}”.`);
      return;
    }

    setIsGenerating(true);
    setGenError(null);
    try {
      const response = await fetch('/api/verbs/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verb: cleaned }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not generate verb sheet.');
      }

      const rawCreated = data.verb as VerbEntry;
      const created: VerbEntry = {
        ...rawCreated,
        createdAt:
          rawCreated.createdAt && !Number.isNaN(Date.parse(rawCreated.createdAt))
            ? rawCreated.createdAt
            : new Date().toISOString(),
      };
      const existingAfterFetch = verbsRef.current.find(
        (v) => v.infinitive.toLowerCase() === created.infinitive.toLowerCase()
      );
      if (existingAfterFetch) {
        setSelectedId(existingAfterFetch.id);
        setVerbInput('');
        setSearchQuery('');
        setView('notebook');
        setToast(`Opened existing sheet for “${existingAfterFetch.infinitive}”.`);
        return;
      }
      const nextVerbs = sortByCreatedDesc([created, ...verbsRef.current]);
      verbsRef.current = nextVerbs;
      setVerbs(nextVerbs);
      if (cloudUidRef.current) {
        void saveVerbToCloud(cloudUidRef.current, created).catch((e) => console.error(e));
      }
      setSelectedId(created.id);
      setVerbInput('');
      setSearchQuery('');
      setView('notebook');
      setToast(`Added “${created.english}” — ${created.infinitive}.`);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Unable to generate verb sheet right now.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateSubmit = (e: FormEvent) => {
    e.preventDefault();
    void generateVerb(verbInput);
  };

  const handleSaveFromDraft = (entry: VerbEntry) => {
    const stamped: VerbEntry = {
      ...entry,
      createdAt:
        entry.createdAt && !Number.isNaN(Date.parse(entry.createdAt))
          ? entry.createdAt
          : new Date().toISOString(),
    };
    const nextVerbs = sortByCreatedDesc([
      stamped,
      ...verbsRef.current.filter((v) => v.id !== stamped.id),
    ]);
    verbsRef.current = nextVerbs;
    setVerbs(nextVerbs);
    if (cloudUidRef.current) {
      void saveVerbToCloud(cloudUidRef.current, stamped).catch((e) => console.error(e));
    }
    setSelectedId(stamped.id);
    setToast(`Saved “${stamped.english}” — ${stamped.infinitive} with draft corrections.`);
  };

  const handleConfirmDelete = () => {
    if (!pendingDeleteId) return;
    const removed = verbs.find((v) => v.id === pendingDeleteId);
    const next = verbs.filter((v) => v.id !== pendingDeleteId);
    setVerbs(next);
    if (cloudUidRef.current) {
      void deleteVerbFromCloud(cloudUidRef.current, pendingDeleteId).catch((e) =>
        console.error(e)
      );
    }
    if (selectedId === pendingDeleteId) {
      setSelectedId(next[0]?.id ?? '');
    }
    setPendingDeleteId(null);
    if (removed) setToast(`Removed “${removed.infinitive}”.`);
  };

  const handleConfirmReset = () => {
    const oldIds = verbs.map((v) => v.id);
    setVerbs(SEED_VERBS);
    setSelectedId(SEED_VERBS[0].id);
    setShowResetConfirm(false);
    setView('notebook');
    if (cloudUidRef.current) {
      void resetVerbsInCloud(cloudUidRef.current, oldIds, SEED_VERBS).catch((e) =>
        console.error(e)
      );
    }
    setToast('Notebook reset to the initial 8 verbs.');
  };

  const handleAddExample = (verbId: string, example: ExampleSentence) => {
    setVerbs((prev) => {
      const next = prev.map((v) =>
        v.id === verbId ? { ...v, examples: [...v.examples, example] } : v
      );
      const updated = next.find((v) => v.id === verbId);
      if (updated && cloudUidRef.current) {
        void updateVerbExamplesInCloud(cloudUidRef.current, updated).catch((e) =>
          console.error(e)
        );
      }
      return next;
    });
    setToast('Added custom example sentence.');
  };

  const handleDeleteExample = (verbId: string, exampleId: string) => {
    setVerbs((prev) => {
      const next = prev.map((v) =>
        v.id === verbId ? { ...v, examples: v.examples.filter((ex) => ex.id !== exampleId) } : v
      );
      const updated = next.find((v) => v.id === verbId);
      if (updated && cloudUidRef.current) {
        void updateVerbExamplesInCloud(cloudUidRef.current, updated).catch((e) =>
          console.error(e)
        );
      }
      return next;
    });
  };

  const handleRecordQuizResult = (isCorrect: boolean) => {
    setStats((prev) => {
      const next = {
        streak: isCorrect ? prev.streak + 1 : 0,
        totalCorrect: prev.totalCorrect + (isCorrect ? 1 : 0),
        totalAnswered: prev.totalAnswered + 1,
      };
      if (cloudUidRef.current) {
        void updateStatsInCloud(cloudUidRef.current, next).catch((e) => console.error(e));
      }
      return next;
    });
  };

  const handleFocusAddVerb = () => {
    setView('notebook');
    window.setTimeout(() => inputRef.current?.focus(), 30);
  };

  if (isCheckingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F4EF] text-[#52525B]">
        <div className="flex items-center gap-2.5 text-sm">
          <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8]" />
          <span>Loading Verbenheft…</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <SignedOutLanding
        onSignIn={(keepSignedIn) => void handleLogin(keepSignedIn)}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  const verbPendingDelete = verbs.find((v) => v.id === pendingDeleteId);

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'notebook', label: 'Notebook' },
    { id: 'translate', label: 'Translate' },
    { id: 'phrases', label: 'Phrases' },
    { id: 'locational', label: 'German locational' },
    { id: 'nonconcrete', label: 'Non concrete' },
    { id: 'checker', label: 'Check Draft' },
    { id: 'practice', label: 'Practice' },
    { id: 'export', label: 'Export' },
  ];

  return (
    <div className="min-h-screen bg-[#F6F4EF] text-[#18181B]">
      {/* Strict 3-zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E6E2D8] bg-[#F6F4EF]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[68px] max-w-[1320px] items-center justify-between gap-6 px-4 sm:px-8">
          <button
            type="button"
            onClick={() => setView('notebook')}
            className="font-display text-xl font-semibold tracking-tight text-[#18181B] whitespace-nowrap shrink-0"
          >
            Verbenheft
          </button>

          <nav className="flex items-center gap-4 overflow-x-auto sm:gap-6" aria-label="Primary">
            {navItems.map((item) => {
              const isActive = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    isActive ? 'text-[#18181B]' : 'text-[#71717A] hover:text-[#18181B]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#1D4ED8]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={handleFocusAddVerb}
              className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Verb
            </button>
            <AccountMenu
              displayName={user.displayName}
              email={user.email}
              busy={isLoggingIn}
              onSwitchAccount={() => void handleSwitchAccount()}
              onSignOut={() => void handleSignOut()}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] px-4 py-7 sm:px-8 sm:py-9">
        <div key={view} className="animate-view-in">
        {view === 'notebook' && (
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
            <aside className="w-full shrink-0 lg:sticky lg:top-24 lg:w-[280px]">
              <div className="paper-card p-3.5">
                <div className="flex items-baseline justify-between px-1 pb-2.5">
                  <span className="text-xs font-medium text-[#52525B]">Saved verbs</span>
                  <span className="font-mono tabular-nums text-xs text-[#71717A]">{verbs.length}</span>
                </div>

                <div className="relative mb-3">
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
                        recordVerbSearch(searchQuery);
                      }
                    }}
                    placeholder="Filter verbs…"
                    aria-label="Filter saved verbs"
                    className="w-full rounded-lg border border-[#E6E2D8] bg-[#FAF9F6] py-2 pl-9 pr-3 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                  />
                </div>

                <nav
                  className="max-h-[280px] overflow-y-auto border-t border-[#ECEAE3] pt-1 lg:max-h-[calc(100vh-260px)]"
                  aria-label="Saved verbs"
                >
                  <GroupedTimelineList
                    items={filteredVerbs}
                    compact
                    forceExpandAll={Boolean(searchQuery.trim())}
                    emptyMessage={`No verbs match “${searchQuery}”.`}
                    renderItems={(monthVerbs) => (
                      <div className="divide-y divide-[#F1EFE9]">
                        {monthVerbs.map((verb) => {
                          const isSelected = activeVerb?.id === verb.id;
                          return (
                            <button
                              key={verb.id}
                              type="button"
                              onClick={() => setSelectedId(verb.id)}
                              className={`flex w-full items-baseline justify-between gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors ${
                                isSelected
                                  ? 'bg-[#EEF3FD] text-[#1D4ED8]'
                                  : 'text-[#18181B] hover:bg-[#F7F5F0]'
                              }`}
                            >
                              <span
                                className={`truncate text-sm ${
                                  isSelected ? 'font-semibold' : 'font-medium'
                                }`}
                              >
                                {verb.english}
                              </span>
                              <span className="shrink-0 text-xs text-[#71717A]">{verb.infinitive}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  />
                </nav>
              </div>
            </aside>

            <div className="min-w-0 flex-1 space-y-5">
              <section
                aria-label="Render a German verb"
                className="paper-card px-5 py-4 sm:px-6"
              >
                <form
                  onSubmit={handleGenerateSubmit}
                  className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
                >
                  <label htmlFor="verb-input" className="sr-only">
                    Enter a German or English verb
                  </label>
                  <input
                    ref={inputRef}
                    id="verb-input"
                    type="text"
                    value={verbInput}
                    onChange={(e) => {
                      setVerbInput(e.target.value);
                      if (genError) setGenError(null);
                    }}
                    placeholder="Enter any German or English verb (e.g. trinken, einkaufen, to read)…"
                    className="flex-1 rounded-lg border border-[#E6E2D8] bg-[#FAF9F6] px-4 py-2.5 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isGenerating || !verbInput.trim()}
                    className="inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#18181B] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#27272A] disabled:opacity-50"
                  >
                    {isGenerating && <Loader2 className="h-4 w-4 animate-spin" />}
                    {isGenerating ? 'Rendering…' : 'Render'}
                  </button>
                </form>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#71717A]">
                  <span>Try:</span>
                  {QUICK_SUGGESTIONS.map((suggestion, idx) => (
                    <span key={suggestion} className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={() => void generateVerb(suggestion)}
                        className="font-mono text-[#52525B] underline decoration-[#D4D4D8] underline-offset-2 hover:text-[#1D4ED8] hover:decoration-[#1D4ED8]"
                      >
                        {suggestion}
                      </button>
                      {idx < QUICK_SUGGESTIONS.length - 1 && <span aria-hidden="true">·</span>}
                    </span>
                  ))}
                </div>

                <SavedSearchesDrawer
                  items={verbSearches}
                  disabled={isGenerating}
                  monospace
                  onSelect={(term) => void generateVerb(term)}
                  onClear={() => {
                    setVerbSearches([]);
                    if (cloudUidRef.current) {
                      void updateSearchesInCloud(cloudUidRef.current, { verbSearches: [] }).catch(
                        (e) => console.error(e)
                      );
                    }
                  }}
                />

                {genError && (
                  <p className="mt-2.5 text-sm text-[#B91C1C]" role="alert">
                    {genError}
                  </p>
                )}
              </section>

              {activeVerb ? (
                <VerbSheet
                  verb={activeVerb}
                  onDelete={(id) => setPendingDeleteId(id)}
                  onAddExample={handleAddExample}
                  onDeleteExample={handleDeleteExample}
                />
              ) : (
                <div className="paper-card px-6 py-14 text-center">
                  <h1 className="font-display text-2xl font-semibold text-[#18181B]">
                    Your notebook is empty
                  </h1>
                  <p className="mt-2 text-sm text-[#52525B]">
                    Enter a German verb above to render conjugations and four example sentences.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowResetConfirm(true)}
                    className="mt-5 rounded-lg border border-[#E6E2D8] px-4 py-2 text-sm font-medium text-[#18181B] hover:bg-[#F5F4F0]"
                  >
                    Restore initial 8 verbs
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {view === 'translate' && (
          <TranslatorPanel
            history={translations}
            savedNouns={nouns}
            onSaveNoun={handleSaveNounFromTranslation}
            onSavePhrase={handleSavePhraseFromTranslation}
            onDeleteNoun={(id) => {
              setNouns((prev) => prev.filter((n) => n.id !== id));
              if (cloudUidRef.current) {
                void deleteNounFromCloud(cloudUidRef.current, id).catch((e) => console.error(e));
              }
              setToast('Noun removed.');
            }}
            onAddHistory={(result: TranslationResult) => {
              const entry: TranslationHistoryItem = {
                id: getTranslationDocId(result.english, result.tone),
                result,
                createdAt: new Date().toISOString(),
              };
              const normEng = normalizeSearchKey(result.english);
              setTranslations((prev) => [
                entry,
                ...prev.filter(
                  (item) =>
                    !(
                      normalizeSearchKey(item.result.english) === normEng &&
                      item.result.tone === result.tone
                    )
                ),
              ]);
              if (cloudUidRef.current) {
                void upsertTranslationToCloud(cloudUidRef.current, entry).catch((e) =>
                  console.error(e)
                );
              }
            }}
            onClearHistory={() => {
              const ids = translations.map((t) => t.id);
              setTranslations([]);
              if (cloudUidRef.current) {
                void clearTranslationsInCloud(cloudUidRef.current, ids).catch((e) =>
                  console.error(e)
                );
              }
              setToast('Translation history cleared.');
            }}
            onCreateVerbSheet={(verb) => void generateVerb(verb)}
            isGeneratingVerb={isGenerating}
          />
        )}

        {view === 'phrases' && (
          <PhrasesPanel
            phrases={phrases}
            recentSearches={phraseSearches}
            onSavePhrase={handleSavePhraseFromTranslation}
            onDeletePhrase={(id) => {
              setPhrases((prev) => prev.filter((p) => p.id !== id));
              if (cloudUidRef.current) {
                void deletePhraseFromCloud(cloudUidRef.current, id).catch((e) => console.error(e));
              }
              setToast('Phrase removed.');
            }}
            onRecordSearch={(term) => {
              setPhraseSearches((prev) => {
                const next = upsertUniqueSearch(prev, term);
                if (cloudUidRef.current) {
                  void updateSearchesInCloud(cloudUidRef.current, { phraseSearches: next }).catch(
                    (e) => console.error(e)
                  );
                }
                return next;
              });
            }}
            onClearSearches={() => {
              setPhraseSearches([]);
              if (cloudUidRef.current) {
                void updateSearchesInCloud(cloudUidRef.current, { phraseSearches: [] }).catch((e) =>
                  console.error(e)
                );
              }
            }}
          />
        )}

        {view === 'locational' && (
          <LocationalPanel
            entries={locational}
            recentSearches={locationalSearches}
            onAddEntries={(items) => {
              const existingKeys = new Set(
                locationalRef.current.map((x) => normalizeSearchKey(x.german))
              );
              const baseMs = Date.now();
              const fresh = items
                .filter((item) => !existingKeys.has(normalizeSearchKey(item.german)))
                .map((item, idx, arr) => ({
                  ...item,
                  createdAt: new Date(baseMs + (arr.length - 1 - idx)).toISOString(),
                }));
              if (fresh.length === 0) return;
              const next = sortByCreatedDesc([...fresh, ...locationalRef.current]);
              locationalRef.current = next;
              setLocational(next);
              if (cloudUidRef.current) {
                void saveLocationalBatchToCloud(cloudUidRef.current, fresh).catch((e) =>
                  console.error(e)
                );
              }
              setToast(
                fresh.length === 1
                  ? 'Saved locational sentence.'
                  : `Added ${fresh.length} locational sentences.`
              );
            }}
            onDeleteEntry={(id) => {
              setLocational((prev) => prev.filter((item) => item.id !== id));
              if (cloudUidRef.current) {
                void deleteLocationalFromCloud(cloudUidRef.current, id).catch((e) =>
                  console.error(e)
                );
              }
              setToast('Entry removed.');
            }}
            onRecordSearch={(term) => {
              setLocationalSearches((prev) => {
                const next = upsertUniqueSearch(prev, term);
                if (cloudUidRef.current) {
                  void updateSearchesInCloud(cloudUidRef.current, {
                    locationalSearches: next,
                  }).catch((e) => console.error(e));
                }
                return next;
              });
            }}
            onClearSearches={() => {
              setLocationalSearches([]);
              if (cloudUidRef.current) {
                void updateSearchesInCloud(cloudUidRef.current, { locationalSearches: [] }).catch(
                  (e) => console.error(e)
                );
              }
            }}
          />
        )}

        {view === 'nonconcrete' && (
          <NonConcretePanel
            entries={nonConcrete}
            recentSearches={nonConcreteSearches}
            onAddEntry={(entry) => {
              const key = normalizeSearchKey(entry.german);
              if (nonConcreteRef.current.some((x) => normalizeSearchKey(x.german) === key)) {
                return;
              }
              const stamped: NonConcreteEntry = {
                ...entry,
                createdAt:
                  entry.createdAt && !Number.isNaN(Date.parse(entry.createdAt))
                    ? entry.createdAt
                    : new Date().toISOString(),
              };
              const next = sortByCreatedDesc([stamped, ...nonConcreteRef.current]);
              nonConcreteRef.current = next;
              setNonConcrete(next);
              if (cloudUidRef.current) {
                void saveNonConcreteToCloud(cloudUidRef.current, stamped).catch((e) =>
                  console.error(e)
                );
              }
              setToast(`Saved “${stamped.german}”.`);
            }}
            onDeleteEntry={(id) => {
              setNonConcrete((prev) => prev.filter((item) => item.id !== id));
              if (cloudUidRef.current) {
                void deleteNonConcreteFromCloud(cloudUidRef.current, id).catch((e) =>
                  console.error(e)
                );
              }
              setToast('Word removed.');
            }}
            onRecordSearch={(term) => {
              setNonConcreteSearches((prev) => {
                const next = upsertUniqueSearch(prev, term);
                if (cloudUidRef.current) {
                  void updateSearchesInCloud(cloudUidRef.current, {
                    nonConcreteSearches: next,
                  }).catch((e) => console.error(e));
                }
                return next;
              });
            }}
            onClearSearches={() => {
              setNonConcreteSearches([]);
              if (cloudUidRef.current) {
                void updateSearchesInCloud(cloudUidRef.current, { nonConcreteSearches: [] }).catch(
                  (e) => console.error(e)
                );
              }
            }}
          />
        )}

        {view === 'checker' && (
          <DraftChecker
            history={drafts}
            onSaveVerb={handleSaveFromDraft}
            onUpsertHistory={(draftText: string, checkResult: DraftCheckResult) => {
              const key = normalizeSearchKey(draftText);
              const entry: DraftHistoryItem = {
                id: getDraftDocId(draftText),
                draft: draftText.trim(),
                result: checkResult,
                createdAt: new Date().toISOString(),
              };
              setDrafts((prev) => [
                entry,
                ...prev.filter((item) => normalizeSearchKey(item.draft) !== key),
              ]);
              if (cloudUidRef.current) {
                void upsertDraftToCloud(cloudUidRef.current, entry).catch((e) =>
                  console.error(e)
                );
              }
            }}
            onDeleteHistoryItem={(id) => {
              setDrafts((prev) => prev.filter((x) => x.id !== id));
              if (cloudUidRef.current) {
                void deleteDraftFromCloud(cloudUidRef.current, id).catch((e) => console.error(e));
              }
            }}
            onClearHistory={() => {
              const ids = drafts.map((d) => d.id);
              setDrafts([]);
              if (cloudUidRef.current) {
                void clearDraftsInCloud(cloudUidRef.current, ids).catch((e) => console.error(e));
              }
            }}
          />
        )}

        {view === 'practice' && (
          <PracticeQuiz
            verbs={verbs}
            streak={stats.streak}
            totalCorrect={stats.totalCorrect}
            totalAnswered={stats.totalAnswered}
            recentTopics={practiceTopics}
            readingSeen={readingSeen}
            onRecordResult={handleRecordQuizResult}
            onRecordTopic={(topicId) => {
              setPracticeTopics((prev) => {
                const next = upsertUniqueSearch(prev, topicId);
                if (cloudUidRef.current) {
                  void updateSearchesInCloud(cloudUidRef.current, { practiceTopics: next }).catch(
                    (e) => console.error(e)
                  );
                }
                return next;
              });
            }}
            onUpdateReadingSeen={(items) => {
              const bounded = items.slice(-500);
              setReadingSeen(bounded);
              if (cloudUidRef.current) {
                void updateSearchesInCloud(cloudUidRef.current, { readingSeen: bounded }).catch(
                  (e) => console.error(e)
                );
              }
            }}
            onClearReadingHistory={() => {
              setPracticeTopics([]);
              setReadingSeen([]);
              if (cloudUidRef.current) {
                void updateSearchesInCloud(cloudUidRef.current, {
                  practiceTopics: [],
                  readingSeen: [],
                }).catch((e) => console.error(e));
              }
            }}
          />
        )}

        {view === 'export' && (
          <ExportPanel
            verbs={verbs}
            userEmail={user.email || user.displayName || 'Signed in'}
            onSignOut={() => void handleSignOut()}
            onRequestReset={() => setShowResetConfirm(true)}
          />
        )}
        </div>
      </main>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-40 rounded-lg border border-[#E5E3DC] bg-[#18181B] px-4 py-2.5 text-sm text-white shadow-md"
        >
          {toast}
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDeleteId)}
        title={verbPendingDelete ? `Delete “${verbPendingDelete.infinitive}”?` : 'Delete verb?'}
        description="This removes the verb sheet from your notebook in the app."
        confirmLabel="Delete verb"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDeleteId(null)}
      />

      <ConfirmModal
        open={showResetConfirm}
        title="Reset to the initial 8 verbs?"
        description="This replaces your current notebook with the starter set (schlafen, sitzen, öffnen, schließen, laufen, putzen, vorbereiten, and machen)."
        confirmLabel="Reset notebook"
        destructive
        onConfirm={handleConfirmReset}
        onCancel={() => setShowResetConfirm(false)}
      />
    </div>
  );
}
