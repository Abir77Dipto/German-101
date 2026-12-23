import type { ExampleSentence, GrammaticalGender, VerbEntry } from '../types';

export function buildFullGermanSentence(ex: ExampleSentence): string {
  const after = ex.germanAfter.trim();
  const needsSpaceBeforeAfter = after.length > 0 && !/^[.,!?;:]/.test(after);
  return `${ex.germanBefore.trim()} ${ex.germanTarget.trim()}${needsSpaceBeforeAfter ? ' ' : ''}${after}`.replace(/\s+/g, ' ');
}

export function formatGenderParen(ex: ExampleSentence): string {
  if (ex.gender === 'plural') {
    return `(**die** ${ex.noun}, plural)`;
  }
  return `(**${ex.baseArticle}** ${ex.noun})`;
}

export function formatVerbToMarkdown(verb: VerbEntry, includeConjugation = false): string {
  const lines: string[] = [];
  lines.push(`### ${verb.english} — ${verb.infinitive}`);
  lines.push('');
  verb.examples.forEach((ex, index) => {
    const after = ex.germanAfter.trim();
    const needsSpaceBeforeAfter = after.length > 0 && !/^[.,!?;:]/.test(after);
    const germanLine = `${ex.germanBefore.trim()} **${ex.germanTarget.trim()}**${needsSpaceBeforeAfter ? ' ' : ''}${after}`;
    lines.push(`${index + 1}. ${ex.english} — ${germanLine} ${formatGenderParen(ex)}`);
  });

  if (verb.note) {
    lines.push('');
    lines.push(`**Note:** ${verb.note}`);
  }

  if (includeConjugation && verb.conjugations.length > 0) {
    lines.push('');
    lines.push('**Present tense:**');
    verb.conjugations.forEach((row) => {
      lines.push(`- ${row.pronoun}: ${row.form}`);
    });
    lines.push(`- Perfekt: ${verb.auxiliary} ${verb.participle}`);
  }

  return lines.join('\n');
}

export function formatNotebookToMarkdown(verbs: VerbEntry[], includeConjugation = false): string {
  return verbs.map((v) => formatVerbToMarkdown(v, includeConjugation)).join('\n\n---\n\n');
}

export function formatVerbToPlainText(verb: VerbEntry, includeConjugation = false): string {
  const lines: string[] = [];
  lines.push(`${verb.english} — ${verb.infinitive}`);
  lines.push('');
  verb.examples.forEach((ex, index) => {
    const german = buildFullGermanSentence(ex);
    const paren = ex.gender === 'plural' ? `(die ${ex.noun}, plural)` : `(${ex.baseArticle} ${ex.noun})`;
    lines.push(`${index + 1}. ${ex.english} — ${german} ${paren}`);
  });

  if (verb.note) {
    lines.push('');
    lines.push(`Note: ${verb.note}`);
  }

  if (includeConjugation && verb.conjugations.length > 0) {
    lines.push('');
    lines.push('Present tense:');
    verb.conjugations.forEach((row) => {
      lines.push(`  ${row.pronoun}: ${row.form}`);
    });
    lines.push(`  Perfekt: ${verb.auxiliary} ${verb.participle}`);
  }

  return lines.join('\n');
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function speakGerman(text: string): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'de-DE';
    utterance.rate = 0.92;
    const voices = window.speechSynthesis.getVoices();
    const germanVoice = voices.find((v) => v.lang.toLowerCase().startsWith('de'));
    if (germanVoice) {
      utterance.voice = germanVoice;
    }
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function getGenderAccentClasses(gender: GrammaticalGender): {
  text: string;
  underline: string;
  label: string;
} {
  switch (gender) {
    case 'der':
      return {
        text: 'text-[#1D4ED8]',
        underline: 'decoration-[#1D4ED8]/40',
        label: 'masculine',
      };
    case 'die':
      return {
        text: 'text-[#B91C1C]',
        underline: 'decoration-[#B91C1C]/40',
        label: 'feminine',
      };
    case 'das':
      return {
        text: 'text-[#0F766E]',
        underline: 'decoration-[#0F766E]/40',
        label: 'neuter',
      };
    case 'plural':
      return {
        text: 'text-[#6D28D9]',
        underline: 'decoration-[#6D28D9]/40',
        label: 'plural',
      };
  }
}
