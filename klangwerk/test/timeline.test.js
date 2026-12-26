import test from 'node:test';
import assert from 'node:assert/strict';
import { planRender, songTimeAt, ffmpegArgs } from '../src/timeline.js';

test('MIDI zero lands on the chosen audio position', () => {
  const late = planRender({ midiDuration: 10, audioDuration: 60, offset: 12.5 });
  assert.deepEqual([late.audioDelay, late.audioSkip], [0, 11.5]);
  assert.equal(late.length, 48.5);
  const early = planRender({ midiDuration: 10, offset: 0.25 });
  assert.deepEqual([early.audioDelay, early.audioSkip], [0.75, 0]);
});

test('frames cover lead, song and decay; limit shortens', () => {
  const plan = planRender({ midiDuration: 8, fps: 30 });
  assert.equal(plan.frames, Math.ceil((1 + 8 + 1.4) * 30));
  assert.equal(songTimeAt(plan, 0), -1);
  assert.equal(songTimeAt(plan, 30), 0);
  assert.equal(planRender({ midiDuration: 8, limit: 2 }).frames, 60);
  assert.throws(() => planRender({ midiDuration: 1, lead: 0.1 }), RangeError);
  assert.throws(() => planRender({ midiDuration: 1, fps: 0 }), RangeError);
});

test('ffmpeg arguments delay or skip the audio, never both', () => {
  const delayed = ffmpegArgs(planRender({ midiDuration: 2 }), { audio: 'a.wav', output: 'o.mp4' });
  assert.ok(delayed.includes('adelay=1000:all=1,apad') && !delayed.includes('-ss'));
  const skipped = ffmpegArgs(planRender({ midiDuration: 2, offset: 5 }), { audio: 'a.wav', output: 'o.mp4' });
  assert.ok(skipped.includes('-ss') && skipped.includes('apad'));
  assert.equal(skipped.at(-1), 'o.mp4');
});

test('a clip from mid-song needs no lead and skips into the audio', () => {
  const plan = planRender({ midiDuration: 120, audioDuration: 200, offset: 2, start: 64, limit: 30 });
  assert.deepEqual([songTimeAt(plan, 0), plan.audioSkip, plan.audioDelay, plan.frames], [64, 66, 0, 900]);
  assert.throws(() => planRender({ midiDuration: 10, start: 60 }), RangeError);
});

test('social clips get fades and loudness normalisation on a finite signal', () => {
  const args = ffmpegArgs(planRender({ midiDuration: 60, limit: 30 }), { audio: 'a.wav', output: 'o.mp4', fade: 0.5, loudness: -14 });
  const audio = args[args.indexOf('-af') + 1];
  assert.match(audio, /apad,atrim=duration=30\.000,loudnorm=I=-14.*afade=t=out:st=29\.500/);
  assert.match(args[args.indexOf('-vf') + 1], /fade=t=out:st=29\.500:d=0\.5$/);
});
