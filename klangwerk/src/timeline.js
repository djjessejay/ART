// Zeitachse des Offline-Renders. Videozeit v -> Songzeit t = v - lead.
import { FLIGHT, DECAY } from './scene.js';

export function planRender({ midiDuration, audioDuration = 0, offset = 0, fps = 30, lead = 1, start = 0, limit } = {}) {
  if (!(fps > 0)) throw new RangeError('fps must be > 0');
  if (!(lead >= FLIGHT)) throw new RangeError(`lead must be >= ${FLIGHT} s (ball flight time)`);
  if (!(start >= 0)) throw new RangeError('start must be >= 0');
  // Ab Songanfang braucht es Vorlauf; mitten im Song fliegen die Bälle bereits (frame(t) ist rein).
  const first = start > 0 ? start : -lead;
  // offset: Position in der Audiodatei, an der MIDI-Zeit 0 liegt.
  const audioStart = offset + first;
  const audioDelay = Math.max(0, -audioStart);
  const audioSkip = Math.max(0, audioStart);
  const full = Math.max(midiDuration + DECAY - first, audioDuration ? audioDuration - audioStart : 0);
  if (!(full > 0)) throw new RangeError('start lies beyond the end of the material');
  const length = limit ? Math.min(limit, full) : full;
  return { fps, first, audioDelay, audioSkip, frames: Math.ceil(length * fps), length };
}

export const songTimeAt = (plan, index) => plan.first + index / plan.fps;

export function ffmpegArgs(plan, { audio, output, crf = 18, fade = 0, loudness }) {
  const length = plan.frames / plan.fps;
  const fadeOut = (length - fade).toFixed(3);
  const args = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(plan.fps), '-c:v', 'mjpeg', '-i', 'pipe:0'];
  if (audio) {
    if (plan.audioSkip > 0) args.push('-ss', plan.audioSkip.toFixed(3));
    args.push('-i', audio, '-map', '0:v:0', '-map', '1:a:0');
    const delay = Math.round(plan.audioDelay * 1000);
    // apad + -t: Ton endet nie vor dem Bild und läuft nie darüber hinaus.
    const filters = [...(delay ? [`adelay=${delay}:all=1`] : []), 'apad'];
    // loudnorm braucht ein endliches Signal, daher vorher auf Cliplänge schneiden.
    if (loudness !== undefined) filters.push(`atrim=duration=${length.toFixed(3)}`, `loudnorm=I=${loudness}:TP=-1:LRA=11`);
    if (fade > 0) filters.push(`afade=t=in:d=${fade}`, `afade=t=out:st=${fadeOut}:d=${fade}`);
    args.push('-af', filters.join(','), '-c:a', 'aac', '-b:a', '320k', '-ar', '48000');
  }
  const videoFade = fade > 0 ? `,fade=t=in:d=${fade},fade=t=out:st=${fadeOut}:d=${fade}` : '';
  args.push(
    // JPEG liefert Full-Range BT.601; YouTube und Co. erwarten Limited-Range BT.709.
    '-vf', `scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p${videoFade}`,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf),
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-t', length.toFixed(3), '-movflags', '+faststart', output,
  );
  return args;
}
