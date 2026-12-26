// Zeitachse des Offline-Renders. Videozeit v -> Songzeit t = v - lead.
import { FLIGHT, DECAY } from './scene.js';

export function planRender({ midiDuration, audioDuration = 0, offset = 0, fps = 30, lead = 1, limit } = {}) {
  if (!(fps > 0)) throw new RangeError('fps must be > 0');
  if (!(lead >= FLIGHT)) throw new RangeError(`lead must be >= ${FLIGHT} s (ball flight time)`);
  // offset: Position in der Audiodatei, an der MIDI-Zeit 0 liegt.
  const shift = lead - offset;
  const audioDelay = Math.max(0, shift);
  const audioSkip = Math.max(0, -shift);
  const full = Math.max(lead + midiDuration + DECAY, audioDuration ? audioDuration - audioSkip + audioDelay : 0);
  const length = limit ? Math.min(limit, full) : full;
  return { fps, lead, audioDelay, audioSkip, frames: Math.ceil(length * fps), length };
}

export const songTimeAt = (plan, index) => index / plan.fps - plan.lead;

export function ffmpegArgs(plan, { audio, output, crf = 18 }) {
  const args = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(plan.fps), '-c:v', 'mjpeg', '-i', 'pipe:0'];
  if (audio) {
    if (plan.audioSkip > 0) args.push('-ss', plan.audioSkip.toFixed(3));
    args.push('-i', audio, '-map', '0:v:0', '-map', '1:a:0');
    const delay = Math.round(plan.audioDelay * 1000);
    // apad + -t: Ton endet nie vor dem Bild und läuft nie darüber hinaus.
    args.push('-af', `${delay ? `adelay=${delay}:all=1,` : ''}apad`, '-c:a', 'aac', '-b:a', '320k', '-ar', '48000');
  }
  args.push(
    // JPEG liefert Full-Range BT.601; YouTube und Co. erwarten Limited-Range BT.709.
    '-vf', 'scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf),
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-t', (plan.frames / plan.fps).toFixed(3), '-movflags', '+faststart', output,
  );
  return args;
}
