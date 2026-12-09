import type { Caption, VoiceLine } from './schemas';

/**
 * Caption limits of the demo-video identity: one line at a time, about 42 characters at most. A
 * longer sentence becomes two captions in a row, never two lines.
 */
export const CAPTION_RULES = { maxLineChars: 42, maxLines: 1, minSeconds: 1, maxSeconds: 6 } as const;

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Fits text into `lines` lines (one by default) of at most `max` characters; two lines are as
 * balanced as the words allow. Returns null when it doesn't fit.
 */
export function wrapCaption(
  text: string,
  max: number = CAPTION_RULES.maxLineChars,
  lines: number = CAPTION_RULES.maxLines,
): string | null {
  const t = text.trim().replace(/\s+/g, ' ');
  if (t.length <= max) return t;
  if (lines < 2) return null;
  const words = t.split(' ');
  let best: string | null = null;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    if (a.length > max || b.length > max) continue;
    const diff = Math.abs(a.length - b.length);
    if (diff < bestDiff) {
      best = `${a}\n${b}`;
      bestDiff = diff;
    }
  }
  return best;
}

interface TimedWord {
  w: string;
  start: number;
  end: number;
}

/** Words of a placed voice line in output time (spread evenly when there is no alignment). */
function wordsOf(line: VoiceLine, start: number): TimedWord[] {
  if (line.words.length)
    return line.words.map((w) => ({ w: w.w, start: start + w.start, end: start + w.end }));
  const words = line.text.trim().split(/\s+/).filter(Boolean);
  const total = words.reduce((n, w) => n + w.length + 1, 0) || 1;
  let at = start;
  return words.map((w) => {
    const d = (line.duration * (w.length + 1)) / total;
    const out = { w, start: at, end: at + d };
    at += d;
    return out;
  });
}

/**
 * Caption cues from the voice-over, in output time: words are packed into cues of one
 * 42-character line and at most 6 s, preferring to end a cue at the end of a sentence; cues shorter
 * than 1 s are stretched into the following gap.
 */
export function cuesFromVoice(spans: { line: VoiceLine; start: number }[]): Caption[] {
  const cues: { start: number; end: number; words: string[] }[] = [];
  for (const { line, start } of [...spans].sort((a, b) => a.start - b.start)) {
    let cur: { start: number; end: number; words: string[] } | null = null;
    for (const w of wordsOf(line, start)) {
      if (cur) {
        const text = [...cur.words, w.w].join(' ');
        const fits = wrapCaption(text) !== null && w.end - cur.start <= CAPTION_RULES.maxSeconds;
        const sentenceDone =
          /[.!?:;]$/.test(cur.words.at(-1)!) && cur.end - cur.start >= CAPTION_RULES.minSeconds;
        if (fits && !sentenceDone) {
          cur.words.push(w.w);
          cur.end = w.end;
          continue;
        }
        cues.push(cur);
      }
      cur = { start: w.start, end: w.end, words: [w.w] };
    }
    if (cur) cues.push(cur);
  }
  return cues.map((c, i) => {
    const next = cues[i + 1]?.start ?? Infinity;
    const end = Math.max(c.end, Math.min(c.start + CAPTION_RULES.minSeconds, next));
    return {
      id: `cap-${i + 1}`,
      start: r3(c.start),
      end: r3(end),
      text: wrapCaption(c.words.join(' ')) ?? c.words.join(' '),
    };
  });
}

/** The cue shown at output time t. */
export function captionAt(captions: Caption[], t: number): Caption | undefined {
  return captions.find((c) => t >= c.start && t < c.end);
}

/**
 * The one line of a cue to show at output time t. Cues made before captions became one line
 * may hold two lines: each gets a share of the cue's time in proportion to its length, so the
 * lines play one after another.
 */
export function captionLineAt(cue: Caption, t: number): string {
  const lines = cue.text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length <= 1) return lines[0] ?? '';
  const total = lines.reduce((n, l) => n + l.length, 0) || 1;
  let at = cue.start;
  for (const line of lines) {
    at += ((cue.end - cue.start) * line.length) / total;
    if (t < at) return line;
  }
  return lines[lines.length - 1]!;
}

/**
 * The words of a caption line, each marked when the voice stresses it. Scripts write UI and
 * product names in Title Case ("click Add Tool"), so a capitalised word that doesn't start a
 * sentence counts as stressed; captions set those in Sora 600.
 */
export function captionEmphasis(line: string): { word: string; strong: boolean }[] {
  const words = line.split(/\s+/).filter(Boolean);
  return words.map((word, i) => {
    const prev = words[i - 1];
    const sentenceStart = !prev || /[.!?:]["”')]*$/.test(prev);
    const bare = word.replace(/^[^\p{L}\p{N}]+/u, '');
    const strong = !sentenceStart && /^\p{Lu}/u.test(bare) && bare !== 'I' && !/^I['’]/.test(bare);
    return { word, strong };
  });
}

/**
 * New generated cues merged with hand-edited ones: edited cues stay, and generated cues that
 * overlap them are dropped.
 */
export function mergeCaptions(generated: Caption[], current: Caption[]): Caption[] {
  const edited = current.filter((c) => c.edited);
  const fresh = generated.filter((g) => !edited.some((e) => g.start < e.end && e.start < g.end));
  const all = [...edited, ...fresh].sort((a, b) => a.start - b.start);
  const used = new Set(edited.map((e) => e.id));
  let n = 0;
  return all.map((c) => {
    if (c.edited) return c;
    let id: string;
    do id = `cap-${++n}`;
    while (used.has(id));
    used.add(id);
    return { ...c, id };
  });
}
