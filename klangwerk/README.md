# Klangwerk

MIDI-gesteuerte Instrumentenanimation im Synthwave-Look: Neon-Glockenspiel mit ballistischen Bällen, Laserharfe, Pulsring mit JJ-Logo. Eigene Entwürfe, inspiriert vom Prinzip hinter Animusic (die Musik choreografiert die Maschine). Keine Abhängigkeiten.

## Start

    npm run serve      # http://127.0.0.1:8080
    npm test
    npm run export -- song.mid csv > events.csv

Play startet die Demo. Über das Dateifeld lädt eine eigene .mid (Format 0/1). "MIDI live" nimmt ein Web-MIDI-Gerät (Chromium, Firefox).

## Klang und Funkeln

Das Glockenspiel klingt als Steelpan (Grundton, leicht schwebende Oktave, Duodezime, kurzer Tonhöhenfall beim Anschlag). Jeder Treffer funkelt 0.6 s in Lagunen-, Sonnen- und Korallenfarben. Das betrifft Vorschau-Synth und beide Themes; eine eigene Audiospur im Render bleibt unverändert.

## Themes

| Theme | Bühne |
|---|---|
| Kosmos (Standard) | Blume des Lebens (Kick), Metatron-Figuren und Wellenachse (Harfe), Kristalle (Glockenspiel), Galaxien |
| Neon | Laserharfe, Bodenraster, JJ-Kreislogo |

Beide Renderer lesen denselben frame(score, t); Trefferpunkte und Sync sind identisch.

## Bloom (WebGPU)

Nur im Theme Kosmos. Die 2D-Szene wird pro Frame als Textur hochgeladen, ein Bright-Pass trennt helle Linien ab, sechs Halbstufen werden nach unten und oben gefiltert und per Screen-Blend zurückgemischt. Die Kick hebt die Stärke um bis zu 60 %. Ohne WebGPU (oder bei Geräteverlust) bleibt das 2D-Bild, der Schalter ist dann deaktiviert. WebGPU braucht einen sicheren Kontext (localhost oder HTTPS).

```mermaid
flowchart LR
  A[Canvas 2D] --> B[Textur] --> C[Bright-Pass] --> D[Downsample x5] --> E[Upsample x5] --> F[Composite]
  B --> F
```

Vor einem Auftritt zusätzlich prüfen: Bildrate auf der Ziel-GPU, Bloom an und aus während der Wiedergabe.

## MP4-Render für Blue Dimension

Voraussetzungen: ffmpeg und Playwright mit Chromium (`npm i -g playwright && npx playwright install chromium`, bei globaler Installation `NODE_PATH="$(npm root -g)"` setzen). Der Live-Betrieb bleibt ohne Abhängigkeiten.

    npm run render -- --limit 10                      # Probelauf mit Demo
    npm run render -- track.mid --audio track.wav --offset 0.42 --out bd-teaser.mp4

### Social Clips (16:9)

    npm run render -- track.mid --audio track.wav --offset 0.42 --social --start 64 --duration 30 --out bd-clip.mp4

| Eigenschaft | Wert |
|---|---|
| Bild | 1920x1080, H.264, 30 fps |
| Länge | 30 s, mit `--duration` änderbar |
| Blenden | 0.5 s Bild und Ton |
| Lautheit | -14 LUFS, True Peak -1 dB (ein Durchlauf, Abweichung möglich) |
| Titel | 10 % Sicherheitsrand unten |
| Thumbnail | `bd-clip.jpg`, Bild aus der Clipmitte |

`--start` zählt in Songzeit; im Takt: (Takt - 1) x 4 x 60 / BPM. Längen- und Lautheitsvorgaben der Plattformen ändern sich, vor dem Upload prüfen.

### Hochkant (9:16)

    npm run render -- track.mid --audio track.wav --offset 0.42 --social --format 9x16 --start 64 --out bd-story.mp4

1080x1920, eigene Anordnung derselben Bühne (nur Theme Kosmos). Trefferzeiten sind identisch zum Querformat. Der Titel liegt oberhalb der unteren 20 %, die Player überdecken.

`--offset` ist die Sekunde in der Audiodatei, auf der MIDI-Zeit 0 liegt (meist der erste Downbeat). Das Video beginnt 1 s davor, damit die ersten Bälle fliegen können; liegt der Downbeat später, wird der Anfang der Audiodatei abgeschnitten. Ausgabe: H.264 (CRF 18, BT.709), AAC 320 kbit/s. Alle Optionen: `npm run render -- --help`.

Jedes Bild wird einzeln berechnet, die Renderzeit hängt von der Maschine ab, die Synchronität nicht. Gedacht für Clips und einzelne Tracks, nicht für eine ganze Sechs-Stunden-Sendung. Musik nur mit den nötigen Rechten veröffentlichen.

Manuell prüfen: Downbeat im Video gegen die Kick (Offset), Titel lesbar auf dem Handy.

## OSC für TouchDesigner

    npm run osc -- track.mid --host 127.0.0.1 --port 9000 --delay 2 --loop

| Adresse | Argumente |
|---|---|
| /klangwerk/launch | slot (i), velocity (i), Flugzeit (f); 0.9 s vor dem Treffer |
| /klangwerk/bells | slot (i), pitch (i), velocity (i), Dauer (f) |
| /klangwerk/harp | wie oben |
| /klangwerk/pulse | wie oben |

In TouchDesigner: OSC In DAT oder OSC In CHOP, Port 9000. Den Ton separat starten und MIDI-Zeit 0 auf `--delay` Sekunden nach dem Programmstart legen; eine Clock-Kopplung (Link, MIDI Clock) gibt es noch nicht. Die Genauigkeit hängt an den Node-Timern (Millisekundenbereich). UDP ist unverschlüsselt und ohne Anmeldung: nur im eigenen Netz verwenden.

## Architektur

```mermaid
flowchart LR
  F[.mid Datei] --> P[midi.js]
  D[demo.js] --> S
  P --> S[scene.js buildScore]
  L[Web MIDI] --> S
  S --> B[ballistics.js]
  S --> R["frame(score, t)"]
  C[(AudioContext Uhr)] --> R
  C --> Y[synth.js]
  R --> V[render.js Canvas]
  S --> E[export-events.js CSV/JSON]
```

## Modell

Ein Ball startet bei t_hit - T an p0 und erreicht p1 mit v0 = (p1 - p0)/T - g·T/2 (Schwerkraft nur in y). frame(score, t) ist eine reine Funktion: gleiche Zeit, gleiches Bild.

| Quelle | Instrument |
|---|---|
| Kanal 10 (Drums) | Pulsring und Bodenraster |
| Tonhöhe unter C3 (48) | Laserharfe, 12 Saiten nach Tonklasse |
| alle anderen | Glockenspiel, bis 24 Stäbe |

Live-Betrieb: Animation und Ton laufen 0.9 s hinter der Eingabe, weil die Bälle Vorlauf brauchen. Für DJ-Sets daher die vorab analysierte .mid verwenden.

## Testplan

Automatisch: Parser (Tempo-Map, Running Status, Fehlerfälle), Treffergenauigkeit, Determinismus, Routing.

Manuell vor einem Auftritt: Ton-Bild-Sync am Ziel-Ausgabegerät (Bluetooth vermeiden), 10 Minuten Dauerlauf, MIDI-Gerät während des Betriebs abziehen und wieder anstecken.

## Roadmap

1. Clock-Sync für OSC (Ableton Link oder MIDI Clock) und Art-Net für DMX.
2. Audio-Analyse als Quelle, wenn keine MIDI-Datei vorliegt.
3. 3D-Bühne in WebGPU mit Kamerafahrten.

## Grenzen

Format 2 und SMPTE-Zeitbasis werden abgelehnt. Sustain-Pedal und Pitch-Bend werden ignoriert. Im Live-Betrieb entstehen die Stäbe aus den zuletzt gespielten Tonhöhen, ihre Positionen können sich dabei verschieben.
