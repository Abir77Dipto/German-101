import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.use(express.json({ limit: '512kb' }));

// Reuse a single Gemini client instance across requests to avoid initialization overhead
let cachedAiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (cachedAiClient) return cachedAiClient;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment.');
  }
  cachedAiClient = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  return cachedAiClient;
}

// Fast bounded in-memory caches for repeated verb & translation lookups
const FAST_MODEL = 'gemini-3.5-flash-lite';
const CACHE_LIMIT = 400;
const verbCache = new Map<string, Record<string, unknown>>();
const translationCache = new Map<string, Record<string, unknown>>();
const locationalCache = new Map<string, Array<Record<string, unknown>>>();
const nonConcreteCache = new Map<string, Record<string, unknown>>();

function normalizeLookupKey(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

function setCache<T>(map: Map<string, T>, key: string, value: T): void {
  if (map.size >= CACHE_LIMIT) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
  map.set(key, value);
}

const VERB_ENTRY_SCHEMA = {
  type: 'object',
  properties: {
    infinitive: { type: 'string' },
    english: { type: 'string' },
    verbType: {
      type: 'string',
      enum: ['Regular', 'Stem-changing', 'Separable', 'Irregular', 'Separable & Irregular'],
    },
    separablePrefix: { type: 'string' },
    auxiliary: { type: 'string', enum: ['haben', 'sein'] },
    participle: { type: 'string' },
    simplePast: { type: 'string' },
    examples: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          pronoun: { type: 'string' },
          english: { type: 'string' },
          germanBefore: { type: 'string' },
          germanTarget: { type: 'string' },
          germanAfter: { type: 'string' },
          baseArticle: { type: 'string', enum: ['der', 'die', 'das'] },
          noun: { type: 'string' },
          gender: { type: 'string', enum: ['der', 'die', 'das', 'plural'] },
          caseUsed: { type: 'string', enum: ['accusative', 'dative', 'prepositional'] },
          verbForm: { type: 'string' },
          articleInSentence: { type: 'string' },
        },
        required: [
          'pronoun',
          'english',
          'germanBefore',
          'germanTarget',
          'germanAfter',
          'baseArticle',
          'noun',
          'gender',
          'caseUsed',
          'verbForm',
          'articleInSentence',
        ],
      },
    },
    conjugations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          pronoun: { type: 'string' },
          form: { type: 'string' },
          stemChangeNote: { type: 'string' },
        },
        required: ['pronoun', 'form', 'stemChangeNote'],
      },
    },
    note: { type: 'string' },
  },
  required: [
    'infinitive',
    'english',
    'verbType',
    'separablePrefix',
    'auxiliary',
    'participle',
    'simplePast',
    'examples',
    'conjugations',
    'note',
  ],
};

const DRAFT_CHECK_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    corrections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          original: { type: 'string' },
          corrected: { type: 'string' },
          issue: { type: 'string' },
          explanation: { type: 'string' },
        },
        required: ['original', 'corrected', 'issue', 'explanation'],
      },
    },
    verbEntry: VERB_ENTRY_SCHEMA,
  },
  required: ['summary', 'corrections', 'verbEntry'],
};

const TRANSLATION_SCHEMA = {
  type: 'object',
  properties: {
    german: { type: 'string' },
    partOfSpeech: { type: 'string' },
    article: { type: 'string' },
    plural: { type: 'string' },
    englishSingular: { type: 'string' },
    englishPlural: { type: 'string' },
    alternatives: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          german: { type: 'string' },
          context: { type: 'string' },
        },
        required: ['german', 'context'],
      },
    },
    exampleEnglish: { type: 'string' },
    exampleGerman: { type: 'string' },
    baseVerb: { type: 'string' },
    grammarNote: { type: 'string' },
  },
  required: [
    'german',
    'partOfSpeech',
    'article',
    'plural',
    'englishSingular',
    'englishPlural',
    'alternatives',
    'exampleEnglish',
    'exampleGerman',
    'baseVerb',
    'grammarNote',
  ],
};

const VERB_SYSTEM_INSTRUCTION =
  'German tutor. Concise JSON only. Exactly 4 present-tense sentences: 1) Ich + der noun, 2) Du + die noun, 3) Er/Sie + das noun, 4) Wir + plural die noun. Accusative unless dative/prep required. Put subject+verb in germanBefore, ONLY article+noun (e.g. "den Fisch") in germanTarget, and remainder/punctuation in germanAfter. All 6 present conjugations (separable: "stem … prefix"). Short note. Verify umlauts, ß, caps, gender.';

const TRANSLATE_SYSTEM_INSTRUCTION =
  'EN-to-DE tutor. Concise JSON only. Verify umlauts, ß, caps, gender. For ANY noun (even plural input): nominative singular article (der/die/das) in "article", bare singular capitalized German noun in "german", full plural with "die" in "plural" (or "no plural"), English singular in "englishSingular", English plural in "englishPlural". For phrases/sentences, leave those 4 empty and set partOfSpeech to "phrase"/"sentence". If verb or paired adjective (e.g. sleepy->schlafen), lowercase infinitive in "baseVerb". Max 2 short alternatives, 1 short example, 1-sentence note.';

const READING_EXERCISE_SCHEMA = {
  type: 'object',
  properties: {
    sentences: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          german: { type: 'string' },
          english: { type: 'string' },
        },
        required: ['german', 'english'],
      },
    },
  },
  required: ['sentences'],
};

const READING_SYSTEM_INSTRUCTION =
  'Return JSON only: exactly 5 short beginner (A1) German sentences (4-8 words, present tense, simple structure) with English translations.';

interface CrawledSentence {
  id: string;
  german: string;
  english: string;
  topic: string;
  vocab?: Array<{ word: string; meaning: string }>;
  tip?: string;
  sourceUrl?: string;
  sourceLabel?: string;
}

const TOPIC_KEYWORDS: Record<string, { label: string; words: string[] }> = {
  mixed: {
    label: 'Everyday',
    words: ['morgen', 'heute', 'gerne', 'wohne', 'kaufen', 'wasser', 'schule', 'musik', 'wetter', 'familie'],
  },
  'daily life and routine': {
    label: 'Daily life',
    words: ['morgen', 'abend', 'arbeiten', 'schlafen', 'aufstehen', 'zeit', 'immer', 'uhr'],
  },
  'food, drinks, and café': {
    label: 'Food & café',
    words: ['kaffee', 'tee', 'brot', 'apfel', 'wasser', 'essen', 'trinken', 'restaurant'],
  },
  'home and family': {
    label: 'Home',
    words: ['haus', 'wohnung', 'küche', 'zimmer', 'fenster', 'mutter', 'bruder', 'tisch'],
  },
  'weather, city, and travel': {
    label: 'Out & about',
    words: ['regen', 'sonne', 'bahnhof', 'stadt', 'bus', 'straße', 'kalt', 'warm'],
  },
};

const EXCLUDED_NAMES_RE = /\b(tom|toms|mary|maria|sami|layla|john|bob|alice|dan|jack|mike|mark|linda|sue)\b/i;
const READING_POOL_TARGET = 30;
const READING_SEEN_LIMIT = 1500;
const readingPools = new Map<string, CrawledSentence[]>();
const readingInFlight = new Map<string, Promise<void>>();

function normalizeSentenceKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9äöüß]+/g, ' ')
    .trim();
}

function isBeginnerFriendlyPair(german: string, english: string): boolean {
  if (!german || !english) return false;
  if (german.length < 12 || german.length > 62) return false;
  if (!/^[A-ZÄÖÜ]/.test(german) || !/[.?!]$/.test(german)) return false;
  // Keep simple single-clause A1 reading sentences without quotes, numbers, or corpus placeholder names
  if (/[":;()\[\]0-9«»„“—–,]/.test(german)) return false;
  if (EXCLUDED_NAMES_RE.test(german) || EXCLUDED_NAMES_RE.test(english)) return false;
  const wordCount = german.split(/\s+/).length;
  return wordCount >= 4 && wordCount <= 8;
}

function pickRandomWords(words: string[], count: number): string[] {
  const pool = [...words];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

async function crawlTatoebaQuery(topicKey: string, query: string): Promise<CrawledSentence[]> {
  const meta = TOPIC_KEYWORDS[topicKey] ?? TOPIC_KEYWORDS.mixed;
  const params = new URLSearchParams({
    from: 'deu',
    to: 'eng',
    query,
    sort: 'random',
    trans_filter: 'limit',
    trans_to: 'eng',
    word_count_min: '4',
    word_count_max: '8',
    limit: '20',
  });

  const url = `https://tatoeba.org/en/api_v0/search?${params.toString()}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Verbenheft/1.0',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(3500),
  });
  if (!res.ok) return [];

  const data = (await res.json()) as {
    results?: Array<{
      id?: number;
      text?: string;
      translations?: Array<Array<{ text?: string; lang?: string; isDirect?: boolean }>>;
    }>;
  };

  const results = Array.isArray(data.results) ? data.results : [];
  const extracted: CrawledSentence[] = [];
  const localSeen = new Set<string>();

  for (const row of results) {
    const german = typeof row.text === 'string' ? row.text.trim() : '';
    const directGroup = Array.isArray(row.translations?.[0]) ? row.translations[0] : [];
    const indirectGroup = Array.isArray(row.translations?.[1]) ? row.translations[1] : [];
    const engCandidates = [...directGroup, ...indirectGroup].filter(
      (t) => t?.lang === 'eng' && typeof t.text === 'string' && t.text.trim().length > 0
    );
    if (engCandidates.length === 0) continue;

    // Pick shortest natural English translation
    engCandidates.sort((a, b) => (a.text?.length ?? 999) - (b.text?.length ?? 999));
    const english = engCandidates[0].text!.trim();

    if (!isBeginnerFriendlyPair(german, english)) continue;
    const key = normalizeSentenceKey(german);
    if (!key || localSeen.has(key)) continue;
    localSeen.add(key);

    const sid = typeof row.id === 'number' ? row.id : null;
    extracted.push({
      id: sid ? `tat-${sid}` : makeId('tat'),
      german,
      english,
      topic: meta.label,
      sourceUrl: sid ? `https://tatoeba.org/en/sentences/show/${sid}` : undefined,
      sourceLabel: sid ? 'Tatoeba' : undefined,
    });
  }

  return extracted;
}

const serverSeenReadingKeys = new Set<string>();

function markServerSeen(key: string): void {
  if (serverSeenReadingKeys.size >= READING_SEEN_LIMIT) {
    const first = serverSeenReadingKeys.values().next().value;
    if (first !== undefined) serverSeenReadingKeys.delete(first);
  }
  serverSeenReadingKeys.add(key);
}

async function refillReadingPool(topicKey: string): Promise<void> {
  const normalizedTopic = TOPIC_KEYWORDS[topicKey] ? topicKey : 'mixed';
  const existingPromise = readingInFlight.get(normalizedTopic);
  if (existingPromise) return existingPromise;

  const task = (async () => {
    try {
      const meta = TOPIC_KEYWORDS[normalizedTopic];
      const queries = pickRandomWords(meta.words, 2);
      const pool = readingPools.get(normalizedTopic) ?? [];
      const poolKeys = new Set(pool.map((s) => normalizeSentenceKey(s.german)));

      for (const q of queries) {
        try {
          const batch = await crawlTatoebaQuery(normalizedTopic, q);
          for (const item of batch) {
            const key = normalizeSentenceKey(item.german);
            if (!key || poolKeys.has(key) || serverSeenReadingKeys.has(key)) continue;
            pool.push(item);
            poolKeys.add(key);
          }
          if (pool.length >= READING_POOL_TARGET) break;
        } catch {
          // continue to next keyword
        }
      }

      readingPools.set(normalizedTopic, pool.slice(0, READING_POOL_TARGET * 2));
    } finally {
      readingInFlight.delete(normalizedTopic);
    }
  })();

  readingInFlight.set(normalizedTopic, task);
  return task;
}

async function warmAllReadingPoolsSequentially(): Promise<void> {
  for (const topicKey of Object.keys(TOPIC_KEYWORDS)) {
    await refillReadingPool(topicKey);
    await new Promise((r) => setTimeout(r, 150));
  }
}

async function generateLeanFallbackSentences(
  topicKey: string,
  count: number,
  avoidSet: Set<string>
): Promise<CrawledSentence[]> {
  const meta = TOPIC_KEYWORDS[topicKey] ?? TOPIC_KEYWORDS.mixed;
  const avoidSample = Array.from(avoidSet).slice(-10).join(' | ');
  const nonce = Math.random().toString(36).slice(2, 6);

  const ai = getAiClient();
  const interaction = await ai.interactions.create({
    model: 'gemini-3.5-flash-lite',
    input: `Topic: ${meta.label}. Need ${count} unique A1 German sentences.${avoidSample ? ` Avoid: ${avoidSample}.` : ''} Seed: ${nonce}.`,
    system_instruction: READING_SYSTEM_INSTRUCTION,
    store: false,
    generation_config: { thinking_level: 'minimal' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: READING_EXERCISE_SCHEMA,
    },
  });

  const jsonText = interaction.output_text?.trim();
  if (!jsonText) return [];
  const parsed = JSON.parse(jsonText) as { sentences?: Array<{ german?: string; english?: string }> };
  const raw = Array.isArray(parsed.sentences) ? parsed.sentences : [];

  return raw
    .map((s, idx) => ({
      id: makeId(`ai-read-${idx}`),
      german: String(s.german ?? '').trim(),
      english: String(s.english ?? '').trim(),
      topic: meta.label,
      sourceLabel: 'Generated',
    }))
    .filter((s) => s.german && s.english && !avoidSet.has(normalizeSentenceKey(s.german)));
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeVerbEntry(raw: Record<string, unknown>, source: 'generated' | 'draft'): Record<string, unknown> {
  const rawExamples = Array.isArray(raw.examples) ? raw.examples : [];
  const examples = rawExamples.map((ex: Record<string, unknown>, idx: number) => ({
    id: makeId(`ex-${idx}`),
    pronoun: String(ex.pronoun ?? ''),
    english: String(ex.english ?? ''),
    germanBefore: String(ex.germanBefore ?? '').trim(),
    germanTarget: String(ex.germanTarget ?? '').trim(),
    germanAfter: String(ex.germanAfter ?? '.').trim(),
    baseArticle: ex.baseArticle === 'der' || ex.baseArticle === 'die' || ex.baseArticle === 'das' ? ex.baseArticle : 'der',
    noun: String(ex.noun ?? ''),
    gender:
      ex.gender === 'der' || ex.gender === 'die' || ex.gender === 'das' || ex.gender === 'plural'
        ? ex.gender
        : 'der',
    caseUsed:
      ex.caseUsed === 'accusative' || ex.caseUsed === 'dative' || ex.caseUsed === 'prepositional'
        ? ex.caseUsed
        : 'accusative',
    verbForm: String(ex.verbForm ?? ''),
    articleInSentence: String(ex.articleInSentence ?? ''),
  }));

  const rawConjugations = Array.isArray(raw.conjugations) ? raw.conjugations : [];
  const conjugations = rawConjugations.map((c: Record<string, unknown>) => ({
    pronoun: String(c.pronoun ?? ''),
    form: String(c.form ?? ''),
    stemChangeNote: c.stemChangeNote ? String(c.stemChangeNote) : undefined,
  }));

  return {
    id: makeId('verb'),
    infinitive: String(raw.infinitive ?? '').trim(),
    english: String(raw.english ?? '').trim(),
    verbType: String(raw.verbType ?? 'Regular'),
    separablePrefix: raw.separablePrefix ? String(raw.separablePrefix).trim() : undefined,
    auxiliary: raw.auxiliary === 'sein' ? 'sein' : 'haben',
    participle: String(raw.participle ?? '').trim(),
    simplePast: String(raw.simplePast ?? '').trim(),
    examples,
    conjugations,
    note: raw.note ? String(raw.note).trim() : undefined,
    source,
    createdAt: new Date().toISOString(),
  };
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (err instanceof SyntaxError) {
    return { status: 502, message: 'Received an unexpected response format. Please try again.' };
  }
  if (msg.includes('GEMINI_API_KEY')) {
    return { status: 500, message: 'Server API key is missing. Please configure GEMINI_API_KEY in Secrets.' };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return { status: 429, message: 'Rate limit reached. Please wait a moment and try again.' };
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return { status: 403, message: 'API key was rejected. Check your key in Settings > Secrets.' };
  }
  return { status: 500, message: msg || 'Request failed. Please try again.' };
}

app.post('/api/verbs/generate', async (req, res) => {
  try {
    const verb = typeof req.body?.verb === 'string' ? req.body.verb.trim() : '';
    if (!verb || verb.length > 80) {
      return res.status(400).json({ error: 'Please enter a German or English verb (up to 80 characters).' });
    }

    const cacheKey = normalizeLookupKey(verb);
    const cached = verbCache.get(cacheKey);
    if (cached) {
      return res.json({ verb: normalizeVerbEntry(cached, 'generated') });
    }

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      input: `Verb: "${verb}"`,
      system_instruction: VERB_SYSTEM_INSTRUCTION,
      store: false,
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: VERB_ENTRY_SCHEMA,
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      return res.status(502).json({ error: 'Empty response from model. Please try again.' });
    }

    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    setCache(verbCache, cacheKey, parsed);
    if (typeof parsed.infinitive === 'string' && parsed.infinitive.trim()) {
      setCache(verbCache, normalizeLookupKey(parsed.infinitive), parsed);
    }

    return res.json({ verb: normalizeVerbEntry(parsed, 'generated') });
  } catch (err) {
    console.error('Error generating verb:', err);
    const { status, message } = extractGeminiError(err);
    return res.status(status).json({ error: message });
  }
});

app.post('/api/verbs/check-draft', async (req, res) => {
  try {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text || text.length > 2500) {
      return res.status(400).json({ error: 'Please paste your German verb draft (1–2,500 characters).' });
    }

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      input: `Review draft and produce corrected 4-sentence verbEntry:\n${text}`,
      system_instruction: `${VERB_SYSTEM_INSTRUCTION} List every umlaut, capitalization, spelling, prefix, conjugation, and article mistake concisely.`,
      store: false,
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: DRAFT_CHECK_SCHEMA,
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      return res.status(502).json({ error: 'Empty response from model. Please try again.' });
    }

    const parsed = JSON.parse(jsonText) as {
      summary?: string;
      corrections?: Array<Record<string, unknown>>;
      verbEntry?: Record<string, unknown>;
    };

    const corrections = (Array.isArray(parsed.corrections) ? parsed.corrections : []).map((c) => ({
      original: String(c.original ?? ''),
      corrected: String(c.corrected ?? ''),
      issue: String(c.issue ?? ''),
      explanation: String(c.explanation ?? ''),
    }));

    const verbEntry = normalizeVerbEntry(parsed.verbEntry ?? {}, 'draft');
    verbEntry.draftCorrections = corrections;

    return res.json({
      summary: String(parsed.summary ?? ''),
      corrections,
      verbEntry,
    });
  } catch (err) {
    console.error('Error checking draft:', err);
    const { status, message } = extractGeminiError(err);
    return res.status(status).json({ error: message });
  }
});

app.post('/api/translate', async (req, res) => {
  try {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const toneRaw = req.body?.tone;
    const tone = toneRaw === 'informal' || toneRaw === 'formal' ? toneRaw : 'neutral';
    const quickPhrase = req.body?.mode === 'phrase';

    if (!text || text.length > 600) {
      return res.status(400).json({ error: 'Please enter English text to translate (up to 600 characters).' });
    }

    const cacheKey = `${tone}:${quickPhrase ? 'p' : 'full'}:${normalizeLookupKey(text)}`;
    const cached = translationCache.get(cacheKey);
    if (cached) {
      return res.json({ translation: cached });
    }

    // Ultra-fast web translation path (~0.4-0.8s) for everyday/standard phrases in the Phrases tab
    if (quickPhrase && tone !== 'formal') {
      try {
        const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|de`;
        const mmRes = await fetch(mmUrl, { signal: AbortSignal.timeout(2500) });
        if (mmRes.ok) {
          const mmData = (await mmRes.json()) as {
            responseData?: { translatedText?: string; match?: number };
          };
          const rawGerman = mmData?.responseData?.translatedText?.trim() ?? '';
          const germanText = decodeHtmlEntities(rawGerman);
          if (germanText && !germanText.toUpperCase().includes('MYMEMORY WARNING')) {
            const fastResult = {
              english: text,
              german: germanText,
              tone,
              partOfSpeech: 'phrase',
              alternatives: [],
              exampleEnglish: '',
              exampleGerman: '',
            };
            setCache(translationCache, cacheKey, fastResult);
            return res.json({ translation: fastResult });
          }
        }
      } catch {
        // Fall through to fast Gemini translation
      }
    }

    const register =
      tone === 'formal' ? 'formal (Sie)' : tone === 'informal' ? 'informal (du)' : 'standard';

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      input: `"${text}" (${register})`,
      system_instruction: TRANSLATE_SYSTEM_INSTRUCTION,
      store: false,
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: TRANSLATION_SCHEMA,
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      return res.status(502).json({ error: 'Empty translation response. Please try again.' });
    }

    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const alternatives = (Array.isArray(parsed.alternatives) ? parsed.alternatives : [])
      .map((a) => ({
        german: String((a as Record<string, unknown>).german ?? '').trim(),
        context: String((a as Record<string, unknown>).context ?? '').trim(),
      }))
      .filter((a) => a.german.length > 0);

    const translation = {
      english: text,
      german: String(parsed.german ?? '').trim(),
      tone,
      partOfSpeech: String(parsed.partOfSpeech ?? 'phrase').trim(),
      article: parsed.article ? String(parsed.article).trim().toLowerCase() : undefined,
      plural: parsed.plural ? String(parsed.plural).trim() : undefined,
      englishSingular: parsed.englishSingular ? String(parsed.englishSingular).trim() : undefined,
      englishPlural: parsed.englishPlural ? String(parsed.englishPlural).trim() : undefined,
      alternatives,
      exampleEnglish: String(parsed.exampleEnglish ?? '').trim(),
      exampleGerman: String(parsed.exampleGerman ?? '').trim(),
      baseVerb: parsed.baseVerb ? String(parsed.baseVerb).trim().toLowerCase() : undefined,
      grammarNote: parsed.grammarNote ? String(parsed.grammarNote).trim() : undefined,
    };

    setCache(translationCache, cacheKey, translation);
    return res.json({ translation });
  } catch (err) {
    console.error('Error translating text:', err);
    const { status, message } = extractGeminiError(err);
    return res.status(status).json({ error: message });
  }
});

app.post('/api/reading/generate', async (req, res) => {
  try {
    const rawTopic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : 'mixed';
    const topicKey = TOPIC_KEYWORDS[rawTopic] ? rawTopic : 'mixed';
    const count = 5;

    const avoidRaw: unknown[] = Array.isArray(req.body?.avoid) ? req.body.avoid : [];
    const avoidSet = new Set<string>();
    for (const item of avoidRaw) {
      if (typeof item === 'string' && item.trim()) {
        avoidSet.add(normalizeSentenceKey(item));
      }
    }

    const drainPool = (): CrawledSentence[] => {
      const pool = readingPools.get(topicKey) ?? [];
      const kept: CrawledSentence[] = [];
      const picked: CrawledSentence[] = [];
      for (const s of pool) {
        const key = normalizeSentenceKey(s.german);
        if (!key || avoidSet.has(key)) continue;
        if (picked.length < count) {
          picked.push(s);
          avoidSet.add(key);
          markServerSeen(key);
        } else {
          kept.push(s);
        }
      }
      readingPools.set(topicKey, kept);
      return picked;
    };

    // Fast path 1: serve immediately from requested topic pool
    let sentences = drainPool();

    // Fast path 2: borrow unseen sentences from already-warm pools immediately (zero wait)
    if (sentences.length < count) {
      for (const [otherTopic, otherPool] of readingPools.entries()) {
        if (otherTopic === topicKey || sentences.length >= count) continue;
        const kept: CrawledSentence[] = [];
        for (const s of otherPool) {
          const key = normalizeSentenceKey(s.german);
          if (!key || avoidSet.has(key)) {
            if (key) kept.push(s);
            continue;
          }
          if (sentences.length < count) {
            sentences.push(s);
            avoidSet.add(key);
            markServerSeen(key);
          } else {
            kept.push(s);
          }
        }
        readingPools.set(otherTopic, kept);
      }
      // Keep the requested topic refilled in the background so future clicks match it directly
      void refillReadingPool(topicKey);
    }

    // Only await a live crawl if ALL pools were completely empty (cold start)
    if (sentences.length < count) {
      await refillReadingPool(topicKey);
      const more = drainPool();
      sentences = [...sentences, ...more].slice(0, count);
    }

    // Last resort only if web pools are completely drained: time-boxed 4.5s AI fallback
    if (sentences.length < count) {
      try {
        const needed = count - sentences.length;
        const timeoutPromise = new Promise<CrawledSentence[]>((resolve) =>
          setTimeout(() => resolve([]), 4500)
        );
        const aiItems = await Promise.race([
          generateLeanFallbackSentences(topicKey, needed, avoidSet),
          timeoutPromise,
        ]);
        for (const item of aiItems) {
          if (sentences.length >= count) break;
          const key = normalizeSentenceKey(item.german);
          if (!key || avoidSet.has(key)) continue;
          avoidSet.add(key);
          markServerSeen(key);
          sentences.push(item);
        }
      } catch (fallbackErr) {
        console.warn('Reading fallback failed:', fallbackErr);
      }
    }

    // Background prefetch whenever pool gets below 15 so next click stays ~20ms
    const remaining = readingPools.get(topicKey)?.length ?? 0;
    if (remaining < 15) {
      void refillReadingPool(topicKey);
    }

    if (sentences.length === 0) {
      return res.status(502).json({ error: 'Could not find fresh sentences right now. Please try again.' });
    }

    return res.json({ sentences });
  } catch (err) {
    console.error('Error generating reading exercises:', err);
    const { status, message } = extractGeminiError(err);
    return res.status(status).json({ error: message });
  }
});

const LOCATIONAL_SCHEMA = {
  type: 'object',
  properties: {
    entries: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          english: { type: 'string' },
          german: { type: 'string' },
          preposition: { type: 'string' },
          noun: { type: 'string' },
          gender: { type: 'string', enum: ['der', 'die', 'das', 'plural'] },
          caseUsed: { type: 'string', enum: ['dative', 'accusative'] },
          phrase: { type: 'string' },
          note: { type: 'string' },
        },
        required: ['english', 'german', 'preposition', 'noun', 'gender', 'caseUsed', 'phrase', 'note'],
      },
    },
  },
  required: ['entries'],
};

const LOCATIONAL_SYSTEM_INSTRUCTION =
  'German tutor. Concise JSON only. For a place, preposition, or list of places, output short natural German sentences contrasting noun genders (der/die/das/plural) in the requested case (dative=Wo? location, accusative=Wohin? direction). If input is a single phrase/sentence, return 4 contrasting sentences (der, die, das, plural) using that preposition/verb when natural. Put exact prepositional phrase (e.g. "im Park", "in der Bäckerei", "in den Bäumen") in "phrase". Keep notes under 12 words. Verify umlauts, contractions (im, am, ins, ans, zum, zur), and dative plural -n endings.';

app.post('/api/locational/generate', async (req, res) => {
  try {
    const queryText = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const caseUsed = req.body?.caseUsed === 'accusative' ? 'accusative' : 'dative';
    if (!queryText || queryText.length > 240) {
      return res.status(400).json({ error: 'Please enter a place, preposition, or sentence (up to 240 characters).' });
    }

    const cacheKey = `${caseUsed}:${normalizeLookupKey(queryText)}`;
    const cached = locationalCache.get(cacheKey);
    if (cached) {
      const baseMs = Date.now();
      return res.json({
        entries: cached.map((item, idx) => ({
          ...item,
          id: makeId(`loc-${idx}`),
          createdAt: new Date(baseMs + (cached.length - 1 - idx)).toISOString(),
        })),
      });
    }

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      input: `"${queryText}" (${caseUsed === 'dative' ? 'dative Wo? location' : 'accusative Wohin? direction'})`,
      system_instruction: LOCATIONAL_SYSTEM_INSTRUCTION,
      store: false,
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: LOCATIONAL_SCHEMA,
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      return res.status(502).json({ error: 'Empty response from model. Please try again.' });
    }

    const parsed = JSON.parse(jsonText) as { entries?: Array<Record<string, unknown>> };
    const rawEntries = Array.isArray(parsed.entries) ? parsed.entries : [];
    const normalized = rawEntries
      .slice(0, 6)
      .map((item) => ({
        english: String(item.english ?? '').trim(),
        german: String(item.german ?? '').trim(),
        preposition: String(item.preposition ?? 'in').trim(),
        noun: String(item.noun ?? '').trim(),
        gender:
          item.gender === 'der' || item.gender === 'die' || item.gender === 'das' || item.gender === 'plural'
            ? item.gender
            : 'der',
        caseUsed: item.caseUsed === 'accusative' ? 'accusative' : 'dative',
        phrase: String(item.phrase ?? '').trim(),
        note: item.note ? String(item.note).trim() : undefined,
        source: 'generated',
      }))
      .filter((e) => e.english && e.german && e.phrase);

    setCache(locationalCache, cacheKey, normalized);
    const baseMs = Date.now();
    return res.json({
      entries: normalized.map((item, idx) => ({
        ...item,
        id: makeId(`loc-${idx}`),
        createdAt: new Date(baseMs + (normalized.length - 1 - idx)).toISOString(),
      })),
    });
  } catch (err) {
    console.error('Error generating locational entries:', err);
    const { status, message } = extractGeminiError(err);
    return res.status(status).json({ error: message });
  }
});

const NON_CONCRETE_SCHEMA = {
  type: 'object',
  properties: {
    english: { type: 'string' },
    german: { type: 'string' },
    category: {
      type: 'string',
      enum: ['Adjective', 'Adverb', 'Abstract', 'Conjunction', 'Preposition', 'Other'],
    },
    article: { type: 'string' },
    exampleEnglish: { type: 'string' },
    exampleGerman: { type: 'string' },
    oppositeOrPair: { type: 'string' },
    note: { type: 'string' },
  },
  required: [
    'english',
    'german',
    'category',
    'article',
    'exampleEnglish',
    'exampleGerman',
    'oppositeOrPair',
    'note',
  ],
};

const NON_CONCRETE_SYSTEM_INSTRUCTION =
  'German tutor. Concise JSON only for non-concrete words (adjectives, adverbs, abstract nouns, conjunctions, prepositions, particles). Put article (der/die/das) ONLY if category is Abstract noun, otherwise empty string. Give 1 short natural example sentence pair, opposite or paired word if common, and a 1-sentence grammar note (comparative, word order, or case). Verify umlauts, ß, and capitalization.';

app.post('/api/nonconcrete/generate', async (req, res) => {
  try {
    const word = typeof req.body?.word === 'string' ? req.body.word.trim() : '';
    if (!word || word.length > 80) {
      return res.status(400).json({ error: 'Please enter a word (up to 80 characters).' });
    }

    const cacheKey = normalizeLookupKey(word);
    const cached = nonConcreteCache.get(cacheKey);
    if (cached) {
      return res.json({
        entry: { ...cached, id: makeId('nc'), createdAt: new Date().toISOString() },
      });
    }

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      input: `"${word}"`,
      system_instruction: NON_CONCRETE_SYSTEM_INSTRUCTION,
      store: false,
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: NON_CONCRETE_SCHEMA,
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      return res.status(502).json({ error: 'Empty response from model. Please try again.' });
    }

    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const allowedCats = ['Adjective', 'Adverb', 'Abstract', 'Conjunction', 'Preposition', 'Other'];
    const category = allowedCats.includes(String(parsed.category)) ? String(parsed.category) : 'Other';
    const article =
      category === 'Abstract' &&
      (parsed.article === 'der' || parsed.article === 'die' || parsed.article === 'das')
        ? parsed.article
        : undefined;

    const entryData: Record<string, unknown> = {
      english: String(parsed.english ?? word).trim(),
      german: String(parsed.german ?? '').trim(),
      category,
      ...(article ? { article } : {}),
      exampleEnglish: String(parsed.exampleEnglish ?? '').trim(),
      exampleGerman: String(parsed.exampleGerman ?? '').trim(),
      ...(parsed.oppositeOrPair ? { oppositeOrPair: String(parsed.oppositeOrPair).trim() } : {}),
      ...(parsed.note ? { note: String(parsed.note).trim() } : {}),
      source: 'generated',
    };

    setCache(nonConcreteCache, cacheKey, entryData);
    if (typeof entryData.german === 'string' && entryData.german) {
      setCache(nonConcreteCache, normalizeLookupKey(entryData.german), entryData);
    }

    return res.json({
      entry: { ...entryData, id: makeId('nc'), createdAt: new Date().toISOString() },
    });
  } catch (err) {
    console.error('Error generating non-concrete entry:', err);
    const { status, message } = extractGeminiError(err);
    return res.status(status).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Verbenheft server running on http://localhost:${PORT}`);
    // Pre-initialize Gemini client so the first AI lookup avoids setup latency
    try {
      getAiClient();
    } catch {
      // Ignored if GEMINI_API_KEY is unset
    }
    // Gently pre-crawl all topic pools sequentially without hitting rate limits
    void warmAllReadingPoolsSequentially();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
