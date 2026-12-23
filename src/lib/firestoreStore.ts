import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  DraftHistoryItem,
  LocationalEntry,
  NonConcreteEntry,
  SavedNounEntry,
  SavedPhraseEntry,
  TranslationHistoryItem,
  VerbEntry,
} from '../types';
import { auth, db } from './googleAuth';
import { sortByCreatedDesc } from '../utils/dateGrouping';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface CloudStats {
  streak: number;
  totalCorrect: number;
  totalAnswered: number;
}

export interface CloudSearches {
  verbSearches: string[];
  phraseSearches: string[];
  practiceTopics: string[];
  readingSeen: string[];
  locationalSearches: string[];
  nonConcreteSearches: string[];
}

export interface CloudWorkspace {
  exists: boolean;
  stats: CloudStats;
  searches: CloudSearches;
  verbs: VerbEntry[];
  nouns: SavedNounEntry[];
  phrases: SavedPhraseEntry[];
  locational: LocationalEntry[];
  nonConcrete: NonConcreteEntry[];
  translations: TranslationHistoryItem[];
  drafts: DraftHistoryItem[];
}

export function toSafeDocId(raw: string, fallbackPrefix = 'item'): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 110);
  if (cleaned.length > 0) return cleaned;
  return `${fallbackPrefix}-${Date.now()}`;
}

function stableHashId(prefix: string, raw: string): string {
  let hash = 2166136261;
  const s = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  for (let i = 0; i < s.length; i++) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${prefix}-${(hash >>> 0).toString(36)}`;
}

export function getTranslationDocId(english: string, tone: string): string {
  return stableHashId('tr', `${english}__${tone}`);
}

export function getDraftDocId(draft: string): string {
  return stableHashId('dr', draft);
}

function clampString(value: string, maxLen: number): string {
  return value.length > maxLen ? value.slice(0, maxLen) : value;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    if (!Number.isNaN(ms)) return new Date(ms).toISOString();
  }
  return new Date(0).toISOString();
}

function serializeVerb(uid: string, verb: VerbEntry) {
  const base: Record<string, unknown> = {
    ownerId: uid,
    infinitive: clampString(verb.infinitive.trim() || 'verb', 80),
    english: clampString(verb.english.trim() || 'to verb', 160),
    verbType: ['Regular', 'Stem-changing', 'Separable', 'Irregular', 'Separable & Irregular'].includes(verb.verbType)
      ? verb.verbType
      : 'Regular',
    auxiliary: verb.auxiliary === 'sein' ? 'sein' : 'haben',
    participle: clampString(verb.participle.trim() || verb.infinitive.trim() || 'gemacht', 80),
    simplePast: clampString((verb.simplePast ?? '').trim(), 80),
    examples: (verb.examples ?? []).slice(0, 40),
    conjugations: (verb.conjugations ?? []).slice(0, 12),
    source: ['seed', 'generated', 'draft', 'custom'].includes(verb.source) ? verb.source : 'generated',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (verb.separablePrefix?.trim()) base.separablePrefix = clampString(verb.separablePrefix.trim(), 40);
  if (verb.note?.trim()) base.note = clampString(verb.note.trim(), 1200);
  if (verb.draftCorrections && verb.draftCorrections.length > 0) {
    base.draftCorrections = verb.draftCorrections.slice(0, 30);
  }
  return stripUndefined(base);
}

function serializeNoun(uid: string, noun: SavedNounEntry) {
  const article = noun.article === 'der' || noun.article === 'die' || noun.article === 'das' ? noun.article : 'der';
  const base: Record<string, unknown> = {
    ownerId: uid,
    english: clampString(noun.english.trim() || 'noun', 120),
    article,
    noun: clampString(noun.noun.trim() || 'Wort', 120),
    plural: clampString((noun.plural || 'no plural').trim(), 120),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (noun.englishPlural?.trim()) base.englishPlural = clampString(noun.englishPlural.trim(), 120);
  if (noun.exampleGerman?.trim()) base.exampleGerman = clampString(noun.exampleGerman.trim(), 300);
  if (noun.exampleEnglish?.trim()) base.exampleEnglish = clampString(noun.exampleEnglish.trim(), 300);
  return base;
}

function serializePhrase(uid: string, phrase: SavedPhraseEntry) {
  const tone =
    phrase.tone === 'formal' || phrase.tone === 'informal' || phrase.tone === 'neutral'
      ? phrase.tone
      : 'informal';
  const base: Record<string, unknown> = {
    ownerId: uid,
    english: clampString(phrase.english.trim() || 'phrase', 500),
    german: clampString(phrase.german.trim() || 'Phrase', 500),
    tone,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (phrase.grammarNote?.trim()) base.grammarNote = clampString(phrase.grammarNote.trim(), 600);
  return base;
}

function serializeLocational(uid: string, item: LocationalEntry) {
  const gender = ['der', 'die', 'das', 'plural'].includes(item.gender) ? item.gender : 'der';
  const caseUsed = item.caseUsed === 'accusative' ? 'accusative' : 'dative';
  const source = ['seed', 'generated', 'custom'].includes(item.source) ? item.source : 'generated';
  const base: Record<string, unknown> = {
    ownerId: uid,
    english: clampString(item.english.trim() || 'location', 300),
    german: clampString(item.german.trim() || 'Ort', 300),
    preposition: clampString(item.preposition.trim() || 'in', 40),
    noun: clampString(item.noun.trim() || 'Ort', 100),
    gender,
    caseUsed,
    phrase: clampString(item.phrase.trim() || item.preposition.trim() || 'in', 140),
    source,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (item.note?.trim()) base.note = clampString(item.note.trim(), 400);
  return base;
}

function serializeNonConcrete(uid: string, item: NonConcreteEntry) {
  const allowedCats = ['Adjective', 'Adverb', 'Abstract', 'Conjunction', 'Preposition', 'Other'];
  const category = allowedCats.includes(item.category) ? item.category : 'Other';
  const source = ['seed', 'generated', 'custom'].includes(item.source) ? item.source : 'generated';
  const base: Record<string, unknown> = {
    ownerId: uid,
    english: clampString(item.english.trim() || 'word', 180),
    german: clampString(item.german.trim() || 'Wort', 180),
    category,
    exampleEnglish: clampString((item.exampleEnglish ?? '').trim(), 350),
    exampleGerman: clampString((item.exampleGerman ?? '').trim(), 350),
    source,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (item.article?.trim()) base.article = clampString(item.article.trim().toLowerCase(), 10);
  if (item.oppositeOrPair?.trim()) base.oppositeOrPair = clampString(item.oppositeOrPair.trim(), 120);
  if (item.note?.trim()) base.note = clampString(item.note.trim(), 500);
  return base;
}

export async function loadUserWorkspace(uid: string): Promise<CloudWorkspace> {
  const verbsPath = `users/${uid}/verbs`;
  const nounsPath = `users/${uid}/nouns`;
  const phrasesPath = `users/${uid}/phrases`;
  const locPath = `users/${uid}/locational`;
  const ncPath = `users/${uid}/nonconcrete`;
  const translationsPath = `users/${uid}/translations`;
  const draftsPath = `users/${uid}/drafts`;

  try {
    const [
      prefsSnap,
      searchesSnap,
      verbsSnap,
      nounsSnap,
      phrasesSnap,
      locSnap,
      ncSnap,
      transSnap,
      draftsSnap,
    ] = await Promise.all([
      getDoc(doc(db, 'users', uid, 'state', 'prefs')),
      getDoc(doc(db, 'users', uid, 'state', 'searches')),
      getDocs(query(collection(db, verbsPath), where('ownerId', '==', uid), limit(250))),
      getDocs(query(collection(db, nounsPath), where('ownerId', '==', uid), limit(500))),
      getDocs(query(collection(db, phrasesPath), where('ownerId', '==', uid), limit(500))),
      getDocs(query(collection(db, locPath), where('ownerId', '==', uid), limit(400))),
      getDocs(query(collection(db, ncPath), where('ownerId', '==', uid), limit(400))),
      getDocs(query(collection(db, translationsPath), where('ownerId', '==', uid), limit(500))),
      getDocs(query(collection(db, draftsPath), where('ownerId', '==', uid), limit(200))),
    ]);

    const prefsData = prefsSnap.exists() ? prefsSnap.data() : null;
    const searchesData = searchesSnap.exists() ? searchesSnap.data() : null;

    const verbs: VerbEntry[] = verbsSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        infinitive: String(data.infinitive ?? ''),
        english: String(data.english ?? ''),
        verbType: data.verbType ?? 'Regular',
        ...(typeof data.separablePrefix === 'string' ? { separablePrefix: data.separablePrefix } : {}),
        auxiliary: data.auxiliary === 'sein' ? 'sein' : 'haben',
        participle: String(data.participle ?? ''),
        simplePast: String(data.simplePast ?? ''),
        examples: Array.isArray(data.examples) ? data.examples : [],
        conjugations: Array.isArray(data.conjugations) ? data.conjugations : [],
        ...(typeof data.note === 'string' ? { note: data.note } : {}),
        ...(Array.isArray(data.draftCorrections) ? { draftCorrections: data.draftCorrections } : {}),
        source: data.source ?? 'generated',
        createdAt: timestampToIso(data.createdAt ?? data.updatedAt),
      };
    });

    const nouns: SavedNounEntry[] = nounsSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        english: String(data.english ?? ''),
        ...(typeof data.englishPlural === 'string' ? { englishPlural: data.englishPlural } : {}),
        article: String(data.article ?? 'der'),
        noun: String(data.noun ?? ''),
        plural: String(data.plural ?? 'no plural'),
        ...(typeof data.exampleGerman === 'string' ? { exampleGerman: data.exampleGerman } : {}),
        ...(typeof data.exampleEnglish === 'string' ? { exampleEnglish: data.exampleEnglish } : {}),
        createdAt: timestampToIso(data.createdAt ?? data.updatedAt),
      };
    });

    const phrases: SavedPhraseEntry[] = phrasesSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        english: String(data.english ?? ''),
        german: String(data.german ?? ''),
        tone: data.tone ?? 'informal',
        ...(typeof data.grammarNote === 'string' ? { grammarNote: data.grammarNote } : {}),
        createdAt: timestampToIso(data.createdAt ?? data.updatedAt),
      };
    });

    const locational: LocationalEntry[] = locSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        english: String(data.english ?? ''),
        german: String(data.german ?? ''),
        preposition: String(data.preposition ?? 'in'),
        noun: String(data.noun ?? ''),
        gender: data.gender ?? 'der',
        caseUsed: data.caseUsed === 'accusative' ? 'accusative' : 'dative',
        phrase: String(data.phrase ?? ''),
        ...(typeof data.note === 'string' ? { note: data.note } : {}),
        source: data.source ?? 'generated',
        createdAt: timestampToIso(data.createdAt ?? data.updatedAt),
      };
    });

    const nonConcrete: NonConcreteEntry[] = ncSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        english: String(data.english ?? ''),
        german: String(data.german ?? ''),
        category: data.category ?? 'Other',
        ...(typeof data.article === 'string' ? { article: data.article } : {}),
        exampleEnglish: String(data.exampleEnglish ?? ''),
        exampleGerman: String(data.exampleGerman ?? ''),
        ...(typeof data.oppositeOrPair === 'string' ? { oppositeOrPair: data.oppositeOrPair } : {}),
        ...(typeof data.note === 'string' ? { note: data.note } : {}),
        source: data.source ?? 'generated',
        createdAt: timestampToIso(data.createdAt ?? data.updatedAt),
      };
    });

    const translations: TranslationHistoryItem[] = transSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        result: data.result,
        createdAt: timestampToIso(data.updatedAt ?? data.createdAt),
      };
    });

    const drafts: DraftHistoryItem[] = draftsSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        draft: String(data.draft ?? ''),
        result: data.result,
        createdAt: timestampToIso(data.updatedAt ?? data.createdAt),
      };
    });

    return {
      exists: prefsSnap.exists(),
      stats: {
        streak: Number(prefsData?.streak) || 0,
        totalCorrect: Number(prefsData?.totalCorrect) || 0,
        totalAnswered: Number(prefsData?.totalAnswered) || 0,
      },
      searches: {
        verbSearches: Array.isArray(searchesData?.verbSearches) ? searchesData.verbSearches : [],
        phraseSearches: Array.isArray(searchesData?.phraseSearches) ? searchesData.phraseSearches : [],
        practiceTopics: Array.isArray(searchesData?.practiceTopics) ? searchesData.practiceTopics : [],
        readingSeen: Array.isArray(searchesData?.readingSeen) ? searchesData.readingSeen : [],
        locationalSearches: Array.isArray(searchesData?.locationalSearches) ? searchesData.locationalSearches : [],
        nonConcreteSearches: Array.isArray(searchesData?.nonConcreteSearches) ? searchesData.nonConcreteSearches : [],
      },
      verbs: sortByCreatedDesc(verbs),
      nouns: sortByCreatedDesc(nouns),
      phrases: sortByCreatedDesc(phrases),
      locational: sortByCreatedDesc(locational),
      nonConcrete: sortByCreatedDesc(nonConcrete),
      translations: sortByCreatedDesc(translations),
      drafts: sortByCreatedDesc(drafts),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}`);
  }
}

export async function initializeUserWorkspace(
  uid: string,
  seed: {
    stats: CloudStats;
    searches: CloudSearches;
    verbs: VerbEntry[];
    nouns: SavedNounEntry[];
    phrases: SavedPhraseEntry[];
    locational: LocationalEntry[];
    nonConcrete: NonConcreteEntry[];
    translations: TranslationHistoryItem[];
    drafts: DraftHistoryItem[];
  }
): Promise<void> {
  try {
    const batchOps: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];

    batchOps.push({
      ref: doc(db, 'users', uid, 'state', 'prefs'),
      data: {
        ownerId: uid,
        streak: Math.max(0, seed.stats.streak),
        totalCorrect: Math.max(0, seed.stats.totalCorrect),
        totalAnswered: Math.max(0, seed.stats.totalAnswered),
        docPrefs: {},
        seeded: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });

    batchOps.push({
      ref: doc(db, 'users', uid, 'state', 'searches'),
      data: {
        ownerId: uid,
        verbSearches: seed.searches.verbSearches.slice(0, 200),
        phraseSearches: seed.searches.phraseSearches.slice(0, 200),
        practiceTopics: seed.searches.practiceTopics.slice(0, 30),
        docSearches: [],
        readingSeen: seed.searches.readingSeen.slice(-500),
        locationalSearches: seed.searches.locationalSearches.slice(0, 200),
        nonConcreteSearches: seed.searches.nonConcreteSearches.slice(0, 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });

    for (const v of seed.verbs.slice(0, 200)) {
      batchOps.push({ ref: doc(db, 'users', uid, 'verbs', toSafeDocId(v.id, 'verb')), data: serializeVerb(uid, v) });
    }
    for (const n of seed.nouns.slice(0, 300)) {
      batchOps.push({ ref: doc(db, 'users', uid, 'nouns', toSafeDocId(n.id, 'noun')), data: serializeNoun(uid, n) });
    }
    for (const p of seed.phrases.slice(0, 300)) {
      batchOps.push({ ref: doc(db, 'users', uid, 'phrases', toSafeDocId(p.id, 'phrase')), data: serializePhrase(uid, p) });
    }
    for (const l of seed.locational.slice(0, 200)) {
      batchOps.push({ ref: doc(db, 'users', uid, 'locational', toSafeDocId(l.id, 'loc')), data: serializeLocational(uid, l) });
    }
    for (const nc of seed.nonConcrete.slice(0, 200)) {
      batchOps.push({ ref: doc(db, 'users', uid, 'nonconcrete', toSafeDocId(nc.id, 'nc')), data: serializeNonConcrete(uid, nc) });
    }
    for (const tr of seed.translations.slice(0, 300)) {
      const id = getTranslationDocId(tr.result.english, tr.result.tone);
      batchOps.push({
        ref: doc(db, 'users', uid, 'translations', id),
        data: {
          ownerId: uid,
          english: clampString(tr.result.english, 500),
          tone: tr.result.tone,
          result: tr.result,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    }
    for (const dr of seed.drafts.slice(0, 100)) {
      const id = getDraftDocId(dr.draft);
      batchOps.push({
        ref: doc(db, 'users', uid, 'drafts', id),
        data: {
          ownerId: uid,
          draft: clampString(dr.draft, 2600),
          result: dr.result,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    }

    const seenPaths = new Set<string>();
    const dedupedOps = batchOps.filter((op) => {
      if (seenPaths.has(op.ref.path)) return false;
      seenPaths.add(op.ref.path);
      return true;
    });

    for (let i = 0; i < dedupedOps.length; i += 400) {
      const batch = writeBatch(db);
      for (const op of dedupedOps.slice(i, i + 400)) {
        batch.set(op.ref, op.data);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/state/prefs`);
  }
}

export async function seedLocationalInCloud(uid: string, items: LocationalEntry[]): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const item of items.slice(0, 20)) {
      batch.set(doc(db, 'users', uid, 'locational', toSafeDocId(item.id, 'loc')), serializeLocational(uid, item));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/locational`);
  }
}

export async function saveLocationalBatchToCloud(uid: string, items: LocationalEntry[]): Promise<void> {
  if (items.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const item of items.slice(0, 20)) {
      batch.set(doc(db, 'users', uid, 'locational', toSafeDocId(item.id, 'loc')), serializeLocational(uid, item));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/locational`);
  }
}

export async function deleteLocationalFromCloud(uid: string, entryId: string): Promise<void> {
  const id = toSafeDocId(entryId, 'loc');
  try {
    await deleteDoc(doc(db, 'users', uid, 'locational', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/locational/${id}`);
  }
}

export async function seedNonConcreteInCloud(uid: string, items: NonConcreteEntry[]): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const item of items.slice(0, 20)) {
      batch.set(doc(db, 'users', uid, 'nonconcrete', toSafeDocId(item.id, 'nc')), serializeNonConcrete(uid, item));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/nonconcrete`);
  }
}

export async function saveNonConcreteToCloud(uid: string, item: NonConcreteEntry): Promise<string> {
  const id = toSafeDocId(item.id, 'nc');
  try {
    await setDoc(doc(db, 'users', uid, 'nonconcrete', id), serializeNonConcrete(uid, item));
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/nonconcrete/${id}`);
  }
}

export async function deleteNonConcreteFromCloud(uid: string, entryId: string): Promise<void> {
  const id = toSafeDocId(entryId, 'nc');
  try {
    await deleteDoc(doc(db, 'users', uid, 'nonconcrete', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/nonconcrete/${id}`);
  }
}

export async function saveVerbToCloud(uid: string, verb: VerbEntry): Promise<string> {
  const id = toSafeDocId(verb.id, 'verb');
  try {
    await setDoc(doc(db, 'users', uid, 'verbs', id), serializeVerb(uid, verb));
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/verbs/${id}`);
  }
}

export async function updateVerbExamplesInCloud(uid: string, verb: VerbEntry): Promise<void> {
  const id = toSafeDocId(verb.id, 'verb');
  try {
    await updateDoc(doc(db, 'users', uid, 'verbs', id), {
      examples: (verb.examples ?? []).slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/verbs/${id}`);
  }
}

export async function deleteVerbFromCloud(uid: string, verbId: string): Promise<void> {
  const id = toSafeDocId(verbId, 'verb');
  try {
    await deleteDoc(doc(db, 'users', uid, 'verbs', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/verbs/${id}`);
  }
}

export async function saveNounToCloud(uid: string, noun: SavedNounEntry): Promise<string> {
  const id = toSafeDocId(noun.id, 'noun');
  try {
    await setDoc(doc(db, 'users', uid, 'nouns', id), serializeNoun(uid, noun));
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/nouns/${id}`);
  }
}

export async function deleteNounFromCloud(uid: string, nounId: string): Promise<void> {
  const id = toSafeDocId(nounId, 'noun');
  try {
    await deleteDoc(doc(db, 'users', uid, 'nouns', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/nouns/${id}`);
  }
}

export async function savePhraseToCloud(uid: string, phrase: SavedPhraseEntry): Promise<string> {
  const id = toSafeDocId(phrase.id, 'phrase');
  try {
    await setDoc(doc(db, 'users', uid, 'phrases', id), serializePhrase(uid, phrase));
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/phrases/${id}`);
  }
}

export async function deletePhraseFromCloud(uid: string, phraseId: string): Promise<void> {
  const id = toSafeDocId(phraseId, 'phrase');
  try {
    await deleteDoc(doc(db, 'users', uid, 'phrases', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/phrases/${id}`);
  }
}

export async function upsertTranslationToCloud(uid: string, item: TranslationHistoryItem): Promise<string> {
  const id = getTranslationDocId(item.result.english, item.result.tone);
  const ref = doc(db, 'users', uid, 'translations', id);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, { result: item.result, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        english: clampString(item.result.english, 500),
        tone: item.result.tone,
        result: item.result,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/translations/${id}`);
  }
}

export async function clearTranslationsInCloud(uid: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    for (let i = 0; i < ids.length; i += 400) {
      const batch = writeBatch(db);
      for (const rawId of ids.slice(i, i + 400)) {
        batch.delete(doc(db, 'users', uid, 'translations', toSafeDocId(rawId, 'tr')));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/translations`);
  }
}

export async function upsertDraftToCloud(uid: string, item: DraftHistoryItem): Promise<string> {
  const id = getDraftDocId(item.draft);
  const ref = doc(db, 'users', uid, 'drafts', id);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, { result: item.result, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        draft: clampString(item.draft, 2600),
        result: item.result,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/drafts/${id}`);
  }
}

export async function deleteDraftFromCloud(uid: string, draftId: string): Promise<void> {
  const id = toSafeDocId(draftId, 'dr');
  try {
    await deleteDoc(doc(db, 'users', uid, 'drafts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/drafts/${id}`);
  }
}

export async function clearDraftsInCloud(uid: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    for (let i = 0; i < ids.length; i += 400) {
      const batch = writeBatch(db);
      for (const rawId of ids.slice(i, i + 400)) {
        batch.delete(doc(db, 'users', uid, 'drafts', toSafeDocId(rawId, 'dr')));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/drafts`);
  }
}

export async function updateStatsInCloud(uid: string, stats: CloudStats): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'state', 'prefs'), {
      streak: Math.max(0, stats.streak),
      totalCorrect: Math.max(0, stats.totalCorrect),
      totalAnswered: Math.max(0, stats.totalAnswered),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/state/prefs`);
  }
}

export async function updateSearchesInCloud(
  uid: string,
  partial: Partial<CloudSearches>
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (partial.verbSearches !== undefined) payload.verbSearches = partial.verbSearches.slice(0, 200);
  if (partial.phraseSearches !== undefined) payload.phraseSearches = partial.phraseSearches.slice(0, 200);
  if (partial.practiceTopics !== undefined) payload.practiceTopics = partial.practiceTopics.slice(0, 30);
  if (partial.readingSeen !== undefined) payload.readingSeen = partial.readingSeen.slice(-500);
  if (partial.locationalSearches !== undefined) payload.locationalSearches = partial.locationalSearches.slice(0, 200);
  if (partial.nonConcreteSearches !== undefined) payload.nonConcreteSearches = partial.nonConcreteSearches.slice(0, 200);
  try {
    await updateDoc(doc(db, 'users', uid, 'state', 'searches'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/state/searches`);
  }
}

export async function resetVerbsInCloud(
  uid: string,
  oldVerbIds: string[],
  seedVerbs: VerbEntry[]
): Promise<void> {
  try {
    if (oldVerbIds.length > 0) {
      for (let i = 0; i < oldVerbIds.length; i += 400) {
        const delBatch = writeBatch(db);
        for (const rawId of oldVerbIds.slice(i, i + 400)) {
          delBatch.delete(doc(db, 'users', uid, 'verbs', toSafeDocId(rawId, 'verb')));
        }
        await delBatch.commit();
      }
    }
    const createBatch = writeBatch(db);
    for (const v of seedVerbs.slice(0, 20)) {
      createBatch.set(doc(db, 'users', uid, 'verbs', toSafeDocId(v.id, 'verb')), serializeVerb(uid, v));
    }
    await createBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/verbs`);
  }
}
