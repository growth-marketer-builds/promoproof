import type { Readability } from './types.js';

/** Rough syllable count for English words. Good enough for a guide score, not for precision. */
export function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const trimmed = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

function label(score: number): string {
  if (score >= 70) return 'Easy to read for most adults';
  if (score >= 60) return 'Plain English';
  if (score >= 50) return 'Fairly hard: some readers may struggle';
  if (score >= 30) return 'Hard: likely too complex for a retail audience';
  return 'Very hard: written for specialists';
}

/**
 * Flesch reading ease with the sentences over 25 words listed. A guide for the FCA Consumer Duty
 * expectation that communications are understood by the people they are aimed at, not a rule.
 */
export function readability(text: string): Readability {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const sentences: { line: number; text: string }[] = [];
  lines.forEach((l, i) => {
    for (const s of l.split(/(?<=[.!?])\s+/)) {
      const t = s.trim();
      if (t && /[a-z]/i.test(t)) sentences.push({ line: i, text: t });
    }
  });
  const words = sentences.flatMap((s) => s.text.split(/\s+/).filter((w) => /[a-z]/i.test(w)));
  if (sentences.length === 0 || words.length === 0) {
    return { score: 100, label: label(100), averageSentenceLength: 0, hardSentences: [] };
  }
  const syl = words.reduce((n, w) => n + syllables(w), 0);
  const asl = words.length / sentences.length;
  const raw = 206.835 - 1.015 * asl - 84.6 * (syl / words.length);
  const score = Math.round(Math.max(0, Math.min(100, raw)));
  const hardSentences = sentences
    .map((s) => ({ ...s, words: s.text.split(/\s+/).filter((w) => /[a-z]/i.test(w)).length }))
    .filter((s) => s.words > 25)
    .sort((a, b) => b.words - a.words)
    .slice(0, 5);
  // A score from a headline or two short lines swings on one word, so it is not shown as a verdict.
  if (words.length < 30) return { score, label: 'Too short to score: reading ease needs about 30 words or more', averageSentenceLength: Math.round(asl * 10) / 10, hardSentences, tooShort: true };
  return { score, label: label(score), averageSentenceLength: Math.round(asl * 10) / 10, hardSentences };
}
