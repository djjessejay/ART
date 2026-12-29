// MIDI (+ optional Audiospur) -> MP4. Braucht ffmpeg und Playwright mit Chromium.
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp, rm, rename, access } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { parseMidi } from '../src/midi.js';
import { demoNotes } from '../src/demo.js';
import { planRender, songTimeAt, ffmpegArgs } from '../src/timeline.js';

const USAGE = `usage: npm run render -- [song.mid] [options]
  --audio FILE      Audiospur (wav, flac, mp3); ohne Angabe Vorschau-Synth
  --offset SEC      Position in der Audiodatei, an der MIDI-Zeit 0 liegt (Standard 0)
  --out FILE        Ausgabe (Standard blue-dimension.mp4)
  --title TEXT      Standard "Blue Dimension"
  --subtitle TEXT   Standard "Radio LoRa · Do 00:00–06:00"
  --format 16x9|9x16  Querformat oder Hochkant (9x16 nur Theme kosmos)
  --size 1080p|720p --fps N --theme kosmos|neon --intensity 0..3
  --social          16:9-Clip: 30 s, Blenden 0.5 s, -14 LUFS, sicherer Titel, Thumbnail
  --start SEC       Clipbeginn in Songzeit (MIDI-Zeit)
  --duration SEC    Cliplänge (--limit ist gleichbedeutend)
  --no-bloom        --swiftshader (Software-GPU, z. B. auf Servern)`;

const SIZES = { '1080p': [1920, 1080], '720p': [1280, 720] };
const FORMATS = { '16x9': 'landscape', '9x16': 'portrait' };
const SYNTH_LIMIT = 600;

function options() {
  const string = (value) => ({ type: 'string', default: value });
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      audio: { type: 'string' }, offset: string('0'), out: string('blue-dimension.mp4'),
      title: string('Blue Dimension'), subtitle: string('Radio LoRa · Do 00:00–06:00'),
      size: string('1080p'), format: string('16x9'), fps: string('30'), theme: string('kosmos'), intensity: string('1.4'),
      limit: { type: 'string' }, duration: { type: 'string' }, start: string('0'),
      social: { type: 'boolean' }, 'no-bloom': { type: 'boolean' }, swiftshader: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log(USAGE);
    process.exit(0);
  }
  const number = (name) => {
    const n = Number(values[name]);
    if (!Number.isFinite(n)) throw new Error(`--${name}: keine Zahl`);
    return n;
  };
  if (!SIZES[values.size]) throw new Error('--size: 1080p oder 720p');
  if (!['kosmos', 'neon'].includes(values.theme)) throw new Error('--theme: kosmos oder neon');
  if (!FORMATS[values.format]) throw new Error('--format: 16x9 oder 9x16');
  if (values.format === '9x16' && values.theme !== 'kosmos') throw new Error('--format 9x16 gibt es nur mit --theme kosmos');
  const length = values.duration ?? values.limit;
  if (length !== undefined && !(Number(length) > 0)) throw new Error('--duration: positive Zahl');
  return {
    ...values,
    midi: positionals[0],
    offset: number('offset'),
    fps: number('fps'),
    intensity: number('intensity'),
    start: number('start'),
    limit: length === undefined ? (values.social ? 30 : undefined) : Number(length),
    fade: values.social ? 0.5 : 0,
    loudness: values.social ? -14 : undefined,
  };
}

// Liefert ausschliesslich Dateien aus dem Klangwerk-Ordner, nur auf Loopback.
async function serve(root) {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript' };
  const server = createServer(async (req, res) => {
    const path = resolve(root, `.${new URL(req.url, 'http://localhost').pathname}`);
    const type = types[extname(path)];
    if (!type || !path.startsWith(root + sep)) return res.writeHead(404).end();
    try {
      const body = await readFile(path);
      res.writeHead(200, { 'content-type': type }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

async function main() {
  const o = options();
  execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  if (o.audio) await access(o.audio);
  const { chromium } = createRequire(import.meta.url)('playwright');

  const notes = o.midi ? parseMidi(await readFile(o.midi)).notes : demoNotes();
  if (!notes.length) throw new Error('MIDI-Datei enthält keine Noten');
  const midiDuration = notes.reduce((m, n) => Math.max(m, n.time + n.duration), 0);
  if (!o.audio && midiDuration > SYNTH_LIMIT) throw new Error(`Vorschau-Synth nur bis ${SYNTH_LIMIT} s, bitte --audio angeben`);
  const audioDuration = o.audio
    ? Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', o.audio]))
    : 0;

  const work = await mkdtemp(join(tmpdir(), 'klangwerk-'));
  const partial = `${o.out}.part.mp4`;
  let server;
  let browser;
  let ffmpeg;
  try {
    server = await serve(fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, ''));
    const args = ['--enable-unsafe-webgpu', '--enable-gpu'];
    if (o.swiftshader) args.push('--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-webgpu-adapter=swiftshader', '--use-angle=swiftshader');
    browser = await chromium.launch({ args });
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/render.html`);
    await page.waitForFunction(() => window.klang);

    const format = FORMATS[o.format];
    const [long, short] = SIZES[o.size];
    const [width, height] = format === 'portrait' ? [short, long] : [long, short];
    const { error } = await page.evaluate((c) => window.klang.init(c), {
      notes, width, height, theme: o.theme, bloom: !o['no-bloom'], intensity: o.intensity,
      title: o.title, subtitle: o.subtitle, quality: 0.95, social: o.social, format,
    });
    if (error) throw new Error(error);

    let audio = o.audio;
    if (!audio) {
      audio = join(work, 'preview.wav');
      await writeFile(audio, Buffer.from(await page.evaluate((n) => window.klang.synthWav(n), notes), 'base64'));
    }

    const plan = planRender({ midiDuration, audioDuration, offset: o.offset, fps: o.fps, start: o.start, limit: o.limit });
    ffmpeg = spawn('ffmpeg', ffmpegArgs(plan, { audio, output: partial, fade: o.fade, loudness: o.loudness }), { stdio: ['pipe', 'inherit', 'inherit'] });
    const closed = once(ffmpeg, 'close');
    ffmpeg.stdin.on('error', () => {}); // Abbruch wird über den Exit-Code gemeldet

    for (let i = 0; i < plan.frames; i++) {
      const jpeg = await page.evaluate((t) => window.klang.renderFrame(t), songTimeAt(plan, i));
      if (ffmpeg.exitCode !== null) break;
      if (o.social && i === plan.frames >> 1) await writeFile(`${o.out.replace(/\.mp4$/i, '')}.jpg`, Buffer.from(jpeg, 'base64'));
      if (!ffmpeg.stdin.write(Buffer.from(jpeg, 'base64'))) await Promise.race([once(ffmpeg.stdin, 'drain'), closed]);
      if (i % (plan.fps * 5) === 0) process.stderr.write(`\r${i}/${plan.frames} Bilder`);
    }
    ffmpeg.stdin.end();
    const [code] = await closed;
    if (code !== 0) throw new Error(`ffmpeg beendet mit Code ${code}`);
    await rename(partial, o.out); // erst jetzt: eine halbe Datei trägt nie den Zielnamen
    process.stderr.write(`\r${o.out}: ${plan.frames} Bilder, ${(plan.frames / plan.fps).toFixed(1)} s\n`);
  } finally {
    ffmpeg?.kill();
    await browser?.close();
    server?.close();
    await rm(work, { recursive: true, force: true });
    await rm(partial, { force: true });
  }
}

main().catch((error) => {
  console.error(`render: ${error.message}`);
  process.exit(1);
});
