export type GrammaticalGender = 'der' | 'die' | 'das' | 'plural';

export type VerbType = 'Regular' | 'Stem-changing' | 'Separable' | 'Irregular' | 'Separable & Irregular';

export interface ExampleSentence {
  id: string;
  pronoun: string;
  english: string;
  germanBefore: string;
  germanTarget: string;
  germanAfter: string;
  baseArticle: 'der' | 'die' | 'das';
  noun: string;
  gender: GrammaticalGender;
  caseUsed: 'accusative' | 'dative' | 'prepositional';
  verbForm: string;
  articleInSentence: string;
  isCustom?: boolean;
}

export interface ConjugationRow {
  pronoun: string;
  form: string;
  stemChangeNote?: string;
}

export interface DraftCorrection {
  original: string;
  corrected: string;
  issue: string;
  explanation: string;
}

export interface VerbEntry {
  id: string;
  infinitive: string;
  english: string;
  verbType: VerbType;
  separablePrefix?: string;
  auxiliary: 'haben' | 'sein';
  participle: string;
  simplePast: string;
  examples: ExampleSentence[];
  conjugations: ConjugationRow[];
  note?: string;
  draftCorrections?: DraftCorrection[];
  source: 'seed' | 'generated' | 'draft' | 'custom';
  createdAt: string;
}

export interface DraftCheckResult {
  summary: string;
  corrections: DraftCorrection[];
  verbEntry: VerbEntry;
}

export type TranslationTone = 'neutral' | 'informal' | 'formal';

export interface TranslationAlternative {
  german: string;
  context: string;
}

export interface TranslationResult {
  english: string;
  german: string;
  tone: TranslationTone;
  partOfSpeech: string;
  article?: string;
  plural?: string;
  englishSingular?: string;
  englishPlural?: string;
  alternatives: TranslationAlternative[];
  exampleEnglish: string;
  exampleGerman: string;
  baseVerb?: string;
  grammarNote?: string;
}

export interface SavedNounEntry {
  id: string;
  english: string;
  englishPlural?: string;
  article: string;
  noun: string;
  plural: string;
  exampleGerman?: string;
  exampleEnglish?: string;
  createdAt: string;
}

export interface SavedPhraseEntry {
  id: string;
  english: string;
  german: string;
  tone: TranslationTone;
  grammarNote?: string;
  createdAt: string;
}

export interface TranslationHistoryItem {
  id: string;
  result: TranslationResult;
  createdAt: string;
}

export interface ReadingVocabItem {
  word: string;
  meaning: string;
}

export interface ReadingExerciseItem {
  id: string;
  german: string;
  english: string;
  topic: string;
  vocab?: ReadingVocabItem[];
  tip?: string;
  sourceUrl?: string;
  sourceLabel?: string;
}

export interface DraftHistoryItem {
  id: string;
  draft: string;
  result: DraftCheckResult;
  createdAt: string;
}

export interface LocationalEntry {
  id: string;
  english: string;
  german: string;
  preposition: string;
  noun: string;
  gender: GrammaticalGender;
  caseUsed: 'dative' | 'accusative';
  phrase: string;
  note?: string;
  source: 'seed' | 'generated' | 'custom';
  createdAt: string;
}

export type NonConcreteCategory =
  | 'Adjective'
  | 'Adverb'
  | 'Abstract'
  | 'Conjunction'
  | 'Preposition'
  | 'Other';

export interface NonConcreteEntry {
  id: string;
  english: string;
  german: string;
  category: NonConcreteCategory;
  article?: string;
  exampleEnglish: string;
  exampleGerman: string;
  oppositeOrPair?: string;
  note?: string;
  source: 'seed' | 'generated' | 'custom';
  createdAt: string;
}

export type AppView =
  | 'notebook'
  | 'translate'
  | 'phrases'
  | 'locational'
  | 'nonconcrete'
  | 'checker'
  | 'practice'
  | 'export';
