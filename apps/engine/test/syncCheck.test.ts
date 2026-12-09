import { describe, expect, it } from 'vitest';
import { parseTimeline, RecorderEvent } from '@studio/core';
import { syncReport, syncText } from '../src/syncCheck';

const bbox = { x: 0, y: 0, w: 10, h: 10 };
const take = {
  id: 'take-1',
  video: 'v.mp4',
  events: 'e.jsonl',
  width: 1000,
  height: 600,
  fps: 30,
  duration: 20,
};
const words = (list: [string, number][]) => list.map(([w, start]) => ({ w, start, end: start + 0.3 }));

function timeline(segments: unknown[] = [{ kind: 'src', from: 0, to: 20 }]) {
  return parseTimeline({
    version: 1,
    takes: [take],
    scenes: [{ id: 'sc-1', kind: 'recording', take: 'take-1', segments }],
    steps: [
      { id: 's1', title: 'Run it', take: 'take-1', from: 0, to: 10 },
      { id: 's2', title: 'Open', take: 'take-1', from: 10, to: 20 },
    ],
    voice: [
      {
        id: 'vo-s1',
        owner: 's1',
        text: 'Now press Run Integration and watch the build.',
        audio: 'a.mp3',
        start: 0.5,
        duration: 3,
        words: words([
          ['Now', 0],
          ['press', 0.3],
          ['Run', 0.6],
          ['Integration', 0.9],
          ['and', 1.4],
          ['watch', 1.6],
          ['the', 1.9],
          ['build.', 2.1],
        ]),
      },
      {
        id: 'vo-s2',
        owner: 's2',
        text: 'Open the chat.',
        audio: 'b.mp3',
        start: 0.5,
        duration: 1.2,
        words: words([
          ['Open', 0],
          ['the', 0.3],
          ['chat.', 0.5],
        ]),
      },
    ],
  });
}

const events = RecorderEvent.array().parse([
  { kind: 'step-start', t: 0, stepId: 's1', title: 'Run it' },
  // "Run" is said at 1.1 s; the click lands at 4 s.
  { kind: 'click', t: 4, stepId: 's1', x: 5, y: 5, target: 'Run Integration', bbox },
  { kind: 'step-start', t: 10, stepId: 's2', title: 'Open' },
  // "chat" is said at 11 s; the click is on time.
  { kind: 'click', t: 11.1, stepId: 's2', x: 5, y: 5, target: 'Chat', bbox },
]);

describe('syncReport', () => {
  it('puts each action next to the word that names it and flags the late one', () => {
    const r = syncReport(timeline(), events);
    const [a, b] = r.steps.flatMap((s) => s.actions);
    expect(a).toMatchObject({ stepId: 's1', word: 'Run', match: 'name', at: 4, wordAt: 1.1 });
    expect(a!.offset).toBeCloseTo(2.9, 2);
    expect(b).toMatchObject({ stepId: 's2', word: 'chat.', offset: expect.closeTo(0.1, 2) });
    expect(r.issues).toHaveLength(1);
    expect(r.issues[0]!.message).toContain('after "Run" is said');
    expect(syncText(r)).toContain('Out of sync (1)');
  });

  it('uses the cue word of a paced action and flags sped-up recording', () => {
    const paced = events.map((e) =>
      e.kind === 'click' && e.stepId === 's1' ? { ...e, t: 1.2, cue: { word: 'watch', at: 1.2 } } : e,
    );
    const r = syncReport(
      timeline([
        { kind: 'src', from: 0, to: 12 },
        { kind: 'speed', from: 12, to: 20, rate: 2 },
      ]),
      paced,
    );
    const a = r.steps[0]!.actions[0]!;
    expect(a).toMatchObject({ match: 'cue', word: 'watch' });
    // Clicked before "watch" was said (2.1 s): the picture runs ahead.
    expect(r.issues.some((i) => i.message.includes('before "watch"'))).toBe(true);
    expect(r.issues.some((i) => i.message.includes('plays at 2×'))).toBe(true);
  });

  it('reports a video in sync', () => {
    const onTime = events.map((e) => (e.kind === 'click' && e.stepId === 's1' ? { ...e, t: 1.2 } : e));
    const r = syncReport(timeline(), onTime);
    expect(r.issues).toEqual([]);
    expect(syncText(r)).toMatch(/^In sync/);
  });
});
