import type { ExampleSentence, VerbEntry } from '../types';

export interface TenseRow {
  pronoun: string;
  englishPronoun: string;
  form: string;
}

export interface TransformedSentence {
  english: string;
  german: string;
  germanTarget: string;
  baseArticle: string;
  noun: string;
  gender: ExampleSentence['gender'];
}

export interface VerbFullTensePack {
  perfektRows: TenseRow[];
  praeteritumRows: TenseRow[];
  plusquamperfektRows: TenseRow[];
  futur1Rows: TenseRow[];
  futur2Rows: TenseRow[];
  konjunktiv2Rows: TenseRow[];
  konjunktiv1Third: string;
  imperativ: { du: string; ihr: string; sie: string };
  partizip1: string;
  partizip2: string;
}

const PRONOUNS: Array<{ de: string; en: string }> = [
  { de: 'ich', en: 'I' },
  { de: 'du', en: 'you' },
  { de: 'er / sie / es', en: 'he / she / it' },
  { de: 'wir', en: 'we' },
  { de: 'ihr', en: 'you (pl.)' },
  { de: 'sie / Sie', en: 'they / you (formal)' },
];

const HABEN_PRESENT = ['habe', 'hast', 'hat', 'haben', 'habt', 'haben'];
const HABEN_PAST = ['hatte', 'hattest', 'hatte', 'hatten', 'hattet', 'hatten'];
const SEIN_PRESENT = ['bin', 'bist', 'ist', 'sind', 'seid', 'sind'];
const SEIN_PAST = ['war', 'warst', 'war', 'waren', 'wart', 'waren'];
const WERDEN_PRESENT = ['werde', 'wirst', 'wird', 'werden', 'werdet', 'werden'];
const WUERDE_FORMS = ['würde', 'würdest', 'würde', 'würden', 'würdet', 'würden'];

const ENGLISH_IRREGULAR_PAST: Record<string, string> = {
  be: 'was',
  have: 'had',
  do: 'did',
  go: 'went',
  come: 'came',
  see: 'saw',
  hear: 'heard',
  speak: 'spoke',
  say: 'said',
  tell: 'told',
  take: 'took',
  give: 'gave',
  get: 'got',
  make: 'made',
  buy: 'bought',
  bring: 'brought',
  drink: 'drank',
  eat: 'ate',
  read: 'read',
  write: 'wrote',
  sit: 'sat',
  sleep: 'slept',
  run: 'ran',
  stand: 'stood',
  find: 'found',
  leave: 'left',
  feel: 'felt',
  keep: 'kept',
  know: 'knew',
  think: 'thought',
  begin: 'began',
  break: 'broke',
  build: 'built',
  send: 'sent',
  spend: 'spent',
  understand: 'understood',
  wake: 'woke',
  win: 'won',
  teach: 'taught',
  catch: 'caught',
  sell: 'sold',
  pay: 'paid',
  drive: 'drove',
  fly: 'flew',
  swim: 'swam',
  sing: 'sang',
  meet: 'met',
  wear: 'wore',
  put: 'put',
  cut: 'cut',
  set: 'set',
  shut: 'shut',
  choose: 'chose',
  forget: 'forgot',
  grow: 'grew',
  hold: 'held',
  lead: 'led',
  lose: 'lost',
  rise: 'rose',
  shake: 'shook',
  throw: 'threw',
  fall: 'fell',
  holdon: 'held on',
};

export function stripEnglishTo(english: string): string {
  const cleaned = english.trim();
  const withoutParen = cleaned.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  const firstMeaning = withoutParen.split(/\s+or\s+|\s*[,/]\s*/i)[0]?.trim() || withoutParen;
  return firstMeaning.replace(/^to\s+/i, '').trim() || cleaned;
}

function pronounIndexForSubject(subject: string): number {
  const s = subject.trim().toLowerCase();
  if (s === 'ich') return 0;
  if (s === 'du') return 1;
  if (s === 'wir') return 3;
  if (s === 'ihr') return 4;
  if (s === 'sie') return 2; // singular 'Sie' (she) in verb sheet examples
  if (s === 'er' || s === 'es' || s === 'man') return 2;
  return 2;
}

/**
 * Normalizes a conjugated subject+verb snippet to its base index (0..5), handling capitalized "Sie"
 * when paired with plural English "They" or "We".
 */
function resolvePronounIndex(ex: ExampleSentence): number {
  const en = ex.english.trim().toLowerCase();
  const sub = ex.pronoun.trim().toLowerCase();
  if (en.startsWith('they ')) return 5;
  if (en.startsWith('we ')) return 3;
  if (en.startsWith('i ')) return 0;
  if (en.startsWith('you ')) {
    return sub === 'ihr' ? 4 : sub === 'sie' ? 5 : 1;
  }
  return pronounIndexForSubject(sub);
}

function toEnglishPastParticipleOrBase(baseIngOrVerb: string): string {
  const w = baseIngOrVerb.toLowerCase();
  const exactMap: Record<string, string> = {
    opening: 'open',
    closing: 'close',
    sitting: 'sit',
    sleeping: 'sleep',
    running: 'run',
    walking: 'walk',
    cleaning: 'clean',
    preparing: 'prepare',
    making: 'make',
    taking: 'take',
    giving: 'give',
    writing: 'write',
    driving: 'drive',
    coming: 'come',
    leaving: 'leave',
    having: 'have',
    tidying: 'tidy',
    studying: 'study',
    carrying: 'carry',
    shopping: 'shop',
    stopping: 'stop',
    putting: 'put',
    cutting: 'cut',
    setting: 'set',
    getting: 'get',
    swimming: 'swim',
    beginning: 'begin',
    wearing: 'wear',
    eating: 'eat',
    drinking: 'drink',
    reading: 'read',
    cooking: 'cook',
    buying: 'buy',
    washing: 'wash',
    watching: 'watch',
    playing: 'play',
    learning: 'learn',
    working: 'work',
    visiting: 'visit',
    helping: 'help',
    calling: 'call',
    talking: 'talk',
    looking: 'look',
    paying: 'pay',
    saying: 'say',
    bringing: 'bring',
    sending: 'send',
    building: 'build',
    using: 'use',
    moving: 'move',
    baking: 'bake',
    placing: 'place',
    changing: 'change',
    saving: 'save',
    serving: 'serve',
    sharing: 'share',
    living: 'live',
  };
  if (exactMap[w]) return exactMap[w];
  if (w.endsWith('ying')) return `${w.slice(0, -4)}ie`;
  if (w.endsWith('ing') && w.length > 4) {
    const stem = w.slice(0, -3);
    if (/(.)\1$/.test(stem) && !/(ll|ss|ff|zz)$/.test(stem)) {
      return stem.slice(0, -1);
    }
    if (/(c|v|z|g|k|s|t|d|p|m|n|r|l)$/.test(stem) && /(ak|ik|ok|uk|at|it|ot|ut|op|ep|ip|iv|av|ev|ov|os|us|as|es|ac|ic|oc|uc|ir|or|ur|ar|er|al|il|ol|ul|am|em|im|om|um|an|en|in|on|un|az|iz|oz|uz|ag|eg|ig|og|ug)$/.test(stem)) {
      // keep simple silent-e heuristics for common verbs
      if (/(clos|open|walk|clean|cook|play|learn|work|drink|eat|read|wash|help|call|look|talk|watch|start|finish|visit|travel|wait|ask|need|want|listen|sing|bring|sleep|sit|stand|buy|sell|send|build|spend|find|keep|feel|hear|hold|jump|kick|kiss|laugh|meet|open|rain|snow|speak|think|turn|wear)/.test(stem)) {
        return stem === 'clos' ? 'close' : stem;
      }
      return `${stem}e`;
    }
    return stem;
  }
  return w;
}

function toEnglishPastSimple(baseVerb: string): string {
  const w = baseVerb.toLowerCase();
  if (ENGLISH_IRREGULAR_PAST[w]) return ENGLISH_IRREGULAR_PAST[w];
  if (w.endsWith('e')) return `${w}d`;
  if (w.endsWith('y') && !/[aeiou]y$/.test(w)) return `${w.slice(0, -1)}ied`;
  return `${w}ed`;
}

function toEnglishBaseFromPresent(word: string): string {
  const w = word.toLowerCase();
  if (w === 'has') return 'have';
  if (w === 'does') return 'do';
  if (w === 'goes') return 'go';
  if (w.endsWith('ies') && w.length > 3) return `${w.slice(0, -3)}y`;
  if (/(ches|shes|sses|xes|zes|oes)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss') && w.length > 3) return w.slice(0, -1);
  return w;
}

function convertEnglishSentence(english: string, tense: 'past' | 'future'): string {
  const trimmed = english.trim();
  // Match progressive: "I am opening the door." / "He is preparing the meal." / "We are walking..."
  const progMatch = trimmed.match(/^([A-Za-z]+)\s+(am|is|are)\s+([a-z]+ing)\b(.*)$/i);
  if (progMatch) {
    const [, subject, , ingVerb, rest] = progMatch;
    const base = toEnglishPastParticipleOrBase(ingVerb);
    if (tense === 'future') {
      return `${subject} will ${base}${rest}`;
    }
    return `${subject} ${toEnglishPastSimple(base)}${rest}`;
  }

  // Match simple present: "I close the cupboard." / "She closes the window." / "We prepare..."
  const simpleMatch = trimmed.match(/^([A-Za-z]+)\s+([a-z]+)\b(.*)$/i);
  if (simpleMatch) {
    const [, subject, verbWord, rest] = simpleMatch;
    const lowerSub = subject.toLowerCase();
    const isThirdSg = lowerSub === 'he' || lowerSub === 'she' || lowerSub === 'it';
    const base = isThirdSg ? toEnglishBaseFromPresent(verbWord) : verbWord.toLowerCase();
    if (tense === 'future') {
      return `${subject} will ${base}${rest}`;
    }
    if (base === 'be') {
      const wasWere = lowerSub === 'we' || lowerSub === 'they' || lowerSub === 'you' ? 'were' : 'was';
      return `${subject} ${wasWere}${rest}`;
    }
    return `${subject} ${toEnglishPastSimple(base)}${rest}`;
  }

  return trimmed;
}

function splitGermanBefore(ex: ExampleSentence): { subject: string; middle: string } {
  const before = ex.germanBefore.trim();
  const verbForm = ex.verbForm.trim();
  if (!before) return { subject: ex.pronoun.trim(), middle: '' };

  if (verbForm) {
    const idx = before.toLowerCase().indexOf(verbForm.toLowerCase());
    if (idx !== -1) {
      const subject = before.slice(0, idx).trim() || ex.pronoun.trim();
      const middle = before.slice(idx + verbForm.length).trim();
      return { subject, middle };
    }
  }

  const parts = before.split(/\s+/);
  const subject = parts[0] || ex.pronoun.trim();
  const middle = parts.slice(2).join(' ').trim();
  return { subject, middle };
}

function cleanGermanAfter(ex: ExampleSentence, verb: VerbEntry): string {
  let after = ex.germanAfter.trim();
  // Remove trailing punctuation; we add "." cleanly at the very end
  after = after.replace(/[.!?]+$/, '').trim();
  if (verb.separablePrefix) {
    const pref = verb.separablePrefix.trim();
    const regex = new RegExp(`\\b${pref}$`, 'i');
    after = after.replace(regex, '').trim();
  }
  return after;
}

/**
 * Generates all 6 Perfekt (spoken past) conjugation rows instantaneously with zero network calls.
 */
export function buildPerfektRows(verb: VerbEntry): TenseRow[] {
  const auxForms = verb.auxiliary === 'sein' ? SEIN_PRESENT : HABEN_PRESENT;
  const participle = verb.participle.trim();
  return PRONOUNS.map((p, i) => ({
    pronoun: p.de,
    englishPronoun: p.en,
    form: `${auxForms[i]} ${participle}`,
  }));
}

/**
 * Generates all 6 Präteritum (written past) conjugation rows from verb.simplePast instantaneously.
 */
export function buildPraeteritumRows(verb: VerbEntry): TenseRow[] {
  const raw = verb.simplePast?.trim();
  if (!raw) return [];

  const parts = raw.split(/\s+/);
  const stem = parts[0];
  const tail = parts.length > 1 ? ` … ${parts.slice(1).join(' ')}` : '';
  const isWeak = stem.endsWith('te') && stem.length > 3;

  let forms: string[];
  if (isWeak) {
    const base = stem.slice(0, -1);
    forms = [
      `${stem}${tail}`,
      `${stem}st${tail}`,
      `${stem}${tail}`,
      `${base}en${tail}`,
      `${stem}t${tail}`,
      `${base}en${tail}`,
    ];
  } else {
    const needsE = /[sßzxtd]$/i.test(stem);
    const ihrNeedsE = /[td]$/i.test(stem);
    forms = [
      `${stem}${tail}`,
      `${stem}${needsE ? 'est' : 'st'}${tail}`,
      `${stem}${tail}`,
      `${stem}en${tail}`,
      `${stem}${ihrNeedsE ? 'et' : 't'}${tail}`,
      `${stem}en${tail}`,
    ];
  }

  return PRONOUNS.map((p, i) => ({
    pronoun: p.de,
    englishPronoun: p.en,
    form: forms[i],
  }));
}

/**
 * Generates all 6 Plusquamperfekt (past perfect / "had ...") rows instantaneously.
 */
export function buildPlusquamperfektRows(verb: VerbEntry): TenseRow[] {
  const auxPast = verb.auxiliary === 'sein' ? SEIN_PAST : HABEN_PAST;
  const participle = verb.participle.trim();
  return PRONOUNS.map((p, i) => ({
    pronoun: p.de,
    englishPronoun: p.en,
    form: `${auxPast[i]} ${participle}`,
  }));
}

/**
 * Generates all 6 Futur I (future: werden + infinitive) conjugation rows instantaneously.
 */
export function buildFuturRows(verb: VerbEntry): TenseRow[] {
  const infinitive = verb.infinitive.trim();
  return PRONOUNS.map((p, i) => ({
    pronoun: p.de,
    englishPronoun: p.en,
    form: `${WERDEN_PRESENT[i]} … ${infinitive}`,
  }));
}

/**
 * Generates all 6 Futur II (future perfect: werden + participle + haben/sein) rows instantaneously.
 */
export function buildFutur2Rows(verb: VerbEntry): TenseRow[] {
  const participle = verb.participle.trim();
  const aux = verb.auxiliary;
  return PRONOUNS.map((p, i) => ({
    pronoun: p.de,
    englishPronoun: p.en,
    form: `${WERDEN_PRESENT[i]} … ${participle} ${aux}`,
  }));
}

/**
 * Generates Konjunktiv II ("would + verb" / polite subjunctive) rows instantaneously.
 */
export function buildKonjunktiv2Rows(verb: VerbEntry): TenseRow[] {
  const infinitive = verb.infinitive.trim();
  return PRONOUNS.map((p, i) => ({
    pronoun: p.de,
    englishPronoun: p.en,
    form: `${WUERDE_FORMS[i]} … ${infinitive}`,
  }));
}

/**
 * Generates Imperative (du / ihr / Sie commands) instantaneously from present-tense conjugations.
 */
export function buildImperativ(verb: VerbEntry): { du: string; ihr: string; sie: string } {
  const prefix = verb.separablePrefix?.trim();
  const rawInf = verb.infinitive.trim();
  const stem = prefix && rawInf.toLowerCase().startsWith(prefix.toLowerCase())
    ? rawInf.slice(prefix.length)
    : rawInf;
  const baseStem = stem.replace(/(en|n)$/i, '');

  const duConj = verb.conjugations.find((c) => c.pronoun.toLowerCase() === 'du')?.form ?? '';
  const ihrConj = verb.conjugations.find((c) => c.pronoun.toLowerCase() === 'ihr')?.form ?? '';

  const needsE = /(d|t|fn|chn|ffn|gn|tm)$/i.test(baseStem);
  let duBase = needsE ? `${baseStem}e` : baseStem;
  if (duConj.includes('…')) {
    const cleanDu = duConj.split('…')[0].trim();
    duBase = cleanDu.replace(/(st|t)$/i, '') || duBase;
    if (needsE && !duBase.endsWith('e')) duBase += 'e';
  }

  const ihrBase = ihrConj
    ? ihrConj.split('…')[0].trim()
    : `${baseStem}${needsE ? 'et' : 't'}`;

  const duForm = prefix ? `${duBase} ${prefix}!` : `${duBase}!`;
  const ihrForm = prefix ? `${ihrBase} ${prefix}!` : `${ihrBase}!`;
  const sieForm = prefix ? `${stem} Sie ${prefix}!` : `${rawInf} Sie!`;

  return { du: duForm, ihr: ihrForm, sie: sieForm };
}

/**
 * Generates Partizip I (present participle, e.g. öffnend) and 3rd-person Konjunktiv I (reported speech).
 */
export function buildExtraForms(verb: VerbEntry): {
  partizip1: string;
  partizip2: string;
  konjunktiv1Third: string;
} {
  const rawInf = verb.infinitive.trim();
  const partizip1 = rawInf.endsWith('n') ? `${rawInf}d` : `${rawInf}end`;
  const partizip2 = verb.participle.trim();

  const prefix = verb.separablePrefix?.trim();
  const baseInf =
    prefix && rawInf.toLowerCase().startsWith(prefix.toLowerCase())
      ? rawInf.slice(prefix.length)
      : rawInf;
  const stem = baseInf.replace(/(en|n)$/i, '');
  const konj1 = prefix ? `er/sie/es ${stem}e ${prefix}` : `er/sie/es ${stem}e`;

  return { partizip1, partizip2, konjunktiv1Third: konj1 };
}

export function buildVerbFullTensePack(verb: VerbEntry): VerbFullTensePack {
  const extras = buildExtraForms(verb);
  return {
    perfektRows: buildPerfektRows(verb),
    praeteritumRows: buildPraeteritumRows(verb),
    plusquamperfektRows: buildPlusquamperfektRows(verb),
    futur1Rows: buildFuturRows(verb),
    futur2Rows: buildFutur2Rows(verb),
    konjunktiv2Rows: buildKonjunktiv2Rows(verb),
    konjunktiv1Third: extras.konjunktiv1Third,
    imperativ: buildImperativ(verb),
    partizip1: extras.partizip1,
    partizip2: extras.partizip2,
  };
}

/**
 * Transforms all example sentences of a verb into full Spoken Past (Perfekt) sentences.
 */
export function buildPastExampleSentences(verb: VerbEntry): TransformedSentence[] {
  const auxForms = verb.auxiliary === 'sein' ? SEIN_PRESENT : HABEN_PRESENT;
  const participle = verb.participle.trim();

  return verb.examples.map((ex) => {
    const idx = resolvePronounIndex(ex);
    const { subject, middle } = splitGermanBefore(ex);
    const extraAfter = cleanGermanAfter(ex, verb);
    const target = ex.germanTarget.trim();
    const parts = [subject, auxForms[idx], middle, target, extraAfter, participle].filter(Boolean);
    const german = `${parts.join(' ').replace(/\s+/g, ' ').trim()}.`;

    return {
      english: convertEnglishSentence(ex.english, 'past'),
      german,
      germanTarget: target,
      baseArticle: ex.gender === 'plural' ? 'die' : ex.baseArticle,
      noun: ex.noun,
      gender: ex.gender,
    };
  });
}

/**
 * Transforms all example sentences of a verb into full Written Past (Präteritum) sentences.
 */
export function buildPraeteritumExampleSentences(verb: VerbEntry): TransformedSentence[] {
  const pratRows = buildPraeteritumRows(verb);
  if (pratRows.length === 0) return [];

  return verb.examples.map((ex) => {
    const idx = resolvePronounIndex(ex);
    const { subject, middle } = splitGermanBefore(ex);
    const extraAfter = cleanGermanAfter(ex, verb);
    const target = ex.germanTarget.trim();
    const formRaw = pratRows[idx]?.form ?? verb.simplePast;
    const formParts = formRaw.split('…').map((s) => s.trim());
    const mainVerb = formParts[0] || '';
    const sepTail = formParts[1] || '';

    const parts = [subject, mainVerb, middle, target, extraAfter, sepTail].filter(Boolean);
    const german = `${parts.join(' ').replace(/\s+/g, ' ').trim()}.`;

    return {
      english: convertEnglishSentence(ex.english, 'past'),
      german,
      germanTarget: target,
      baseArticle: ex.gender === 'plural' ? 'die' : ex.baseArticle,
      noun: ex.noun,
      gender: ex.gender,
    };
  });
}

/**
 * Transforms all example sentences of a verb into full Future (Futur I) sentences.
 */
export function buildFutureExampleSentences(verb: VerbEntry): TransformedSentence[] {
  const infinitive = verb.infinitive.trim();

  return verb.examples.map((ex) => {
    const idx = resolvePronounIndex(ex);
    const { subject, middle } = splitGermanBefore(ex);
    const extraAfter = cleanGermanAfter(ex, verb);
    const target = ex.germanTarget.trim();
    const parts = [subject, WERDEN_PRESENT[idx], middle, target, extraAfter, infinitive].filter(Boolean);
    const german = `${parts.join(' ').replace(/\s+/g, ' ').trim()}.`;

    return {
      english: convertEnglishSentence(ex.english, 'future'),
      german,
      germanTarget: target,
      baseArticle: ex.gender === 'plural' ? 'die' : ex.baseArticle,
      noun: ex.noun,
      gender: ex.gender,
    };
  });
}
