// Standard MIDI File (Format 0/1) -> notes with absolute seconds.
export function parseMidi(buffer) {
  const d = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let p = 0;
  const need = (n) => { if (p + n > d.length) throw new Error('MIDI: unexpected end of file'); };
  const u8 = () => { need(1); return d[p++]; };
  const u16 = () => (u8() << 8) | u8();
  const u32 = () => u16() * 65536 + u16();
  const tag = () => String.fromCharCode(u8(), u8(), u8(), u8());
  const vlq = () => {
    let v = 0;
    for (let i = 0; i < 4; i++) {
      const b = u8();
      v = v * 128 + (b & 0x7f);
      if (!(b & 0x80)) return v;
    }
    throw new Error('MIDI: invalid variable-length quantity');
  };

  if (tag() !== 'MThd') throw new Error('MIDI: missing MThd header');
  const headerLength = u32();
  const format = u16();
  const trackCount = u16();
  const division = u16();
  if (format > 1) throw new Error(`MIDI: format ${format} not supported`);
  if (division & 0x8000) throw new Error('MIDI: SMPTE time division not supported');
  if (division === 0) throw new Error('MIDI: time division is zero');
  p = 8 + headerLength;

  const raw = [];
  const tempos = [{ tick: 0, usPerQuarter: 500000 }];

  for (let track = 0; track < trackCount && p < d.length; ) {
    const id = tag();
    const length = u32();
    const end = p + length;
    need(length);
    if (id !== 'MTrk') { p = end; continue; }

    let tick = 0;
    let status = 0;
    const open = new Map();
    const close = (key, offTick) => {
      const note = open.get(key)?.shift();
      if (note) raw.push({ ...note, offTick });
    };

    while (p < end) {
      tick += vlq();
      need(1);
      if (d[p] & 0x80) status = d[p++];
      else if (status < 0x80 || status >= 0xf0) throw new Error('MIDI: data byte without running status');

      if (status === 0xff) {
        const type = u8();
        const len = vlq();
        need(len);
        if (type === 0x51 && len === 3) {
          tempos.push({ tick, usPerQuarter: (d[p] << 16) | (d[p + 1] << 8) | d[p + 2] });
        }
        p += len;
        status = 0;
      } else if (status === 0xf0 || status === 0xf7) {
        const len = vlq();
        need(len);
        p += len;
        status = 0;
      } else {
        const type = status & 0xf0;
        const channel = status & 0x0f;
        const a = u8();
        const b = type === 0xc0 || type === 0xd0 ? 0 : u8();
        const key = channel * 128 + a;
        if (type === 0x90 && b > 0) {
          if (!open.has(key)) open.set(key, []);
          open.get(key).push({ tick, pitch: a, velocity: b, channel, track });
        } else if (type === 0x80 || type === 0x90) {
          close(key, tick);
        }
      }
    }
    for (const [key, queue] of open) while (queue.length) close(key, tick);
    p = end;
    track++;
  }

  const seconds = tickConverter(tempos, division);
  const notes = raw
    .map((n) => ({
      time: seconds(n.tick),
      duration: seconds(n.offTick) - seconds(n.tick),
      pitch: n.pitch,
      velocity: n.velocity,
      channel: n.channel,
      track: n.track,
    }))
    .sort((a, b) => a.time - b.time || a.pitch - b.pitch);

  return { format, division, notes, duration: notes.reduce((m, n) => Math.max(m, n.time + n.duration), 0) };
}

function tickConverter(tempos, division) {
  const map = [...tempos].sort((a, b) => a.tick - b.tick);
  let time = 0;
  for (let i = 0; i < map.length; i++) {
    if (i > 0) time += ((map[i].tick - map[i - 1].tick) * map[i - 1].usPerQuarter) / division / 1e6;
    map[i] = { ...map[i], time };
  }
  return (tick) => {
    let lo = 0;
    let hi = map.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (map[mid].tick <= tick) lo = mid;
      else hi = mid - 1;
    }
    return map[lo].time + ((tick - map[lo].tick) * map[lo].usPerQuarter) / division / 1e6;
  };
}
