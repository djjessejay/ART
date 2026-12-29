# Wave II: Freigabestand und Vorlagen

Stand: 2026-12-29. Die Werkzeuge setzen keinen Freigabepunkt selbst auf `done` oder `accepted`. Jede Änderung ist eine Eintragung in `collection.json` durch die verantwortliche Person. Dieses Dokument ist keine Rechtsberatung.

## Token 8: Neon Drive

Quelle ist die markenlose Neufassung `11-neon-drive-v2.png`, dasselbe Bild wie P2V-Token 10. Die retuschierte Erstfassung (`00-neon-drive`) ist als `exclude` dokumentiert, weil Kühlergrill und Karosserie weiterhin einem Serienmodell entsprachen.

| Punkt | Zustand | Anmerkung |
|---|---|---|
| Front ohne Emblem, Kühlergrill oder Herstellerform (Neufassung v2) | done | Sichtprüfung am Bild: Lichtleiste statt Grill, kein Emblem, generische Frontform. Keine rechtliche Prüfung. |
| Canva-Nutzungsbedingungen für NFT-Nutzung KI-generierter Inhalte | open | Für P2V-Token 10 am 2026-12-09 von DJ Jesse Jay auf eigene Verantwortung übernommen. Das gilt nicht automatisch für Token 8, und das Genesis-Gate kennt nur `done`. |

Zwei Wege, den offenen Punkt zu schliessen:

1. Die Bedingungen lesen und den Punkt auf `done` setzen, mit einer `note`, was geprüft wurde.
2. Auf eigene Verantwortung übernehmen wie bei P2V. Dafür muss das Genesis-Gate (`build_metadata.py` und `preflight.py`) `accepted` zulassen. Das ist eine Entscheidung für die Kollektion und noch nicht umgesetzt.

## Token 9: 97.5

### Punkt 1: Bildgenerator, Wasserzeichen

Das Bild trug das sichtbare Zeichen "© Gemini Notebook" (Gemini Notebook, früher NotebookLM). Die Retusche (`tools/retouch.py`, `pattern_patch`) entfernt dieses Zeichen. Befund aus der Google-Hilfe, abgerufen am 2026-12-29:

- Plantabelle, Zeile "Watermark Removal": Gemini Notebook ohne Plan Nein, mit Google AI Plus Nein, mit Pro und Ultra Ja. Quelle: https://support.google.com/gemininotebook/answer/16213268
- Dieselbe Seite: Das sichtbare Zeichen können berechtigte Nutzer mit Google AI Pro und Ultra über den Schalter "Visible watermarking" im Profilmenü steuern. In Indien, Südkorea und Vietnam wird es automatisch gesetzt.
- Alle Ausgaben tragen zusätzlich ein unsichtbares SynthID-Wasserzeichen. Die Retusche entfernt es nicht und soll es nicht entfernen.
- Für private Konten gelten die Google-Nutzungsbedingungen (https://policies.google.com/terms). Google beansprucht kein Eigentum am erzeugten Inhalt. Quelle: https://support.google.com/gemininotebook/answer/16179536
- Nicht gelesen: die Google-Nutzungsbedingungen selbst und die Richtlinie zur verbotenen Nutzung. Zur kommerziellen Nutzung steht auf den beiden Hilfeseiten nichts. Daraus folgt weder Erlaubnis noch Verbot.

Was daraus für die Entscheidung folgt:

1. Zu klären ist, mit welchem Plan das Bild entstand. Bei Pro oder Ultra hätte das Zeichen ohnehin abgeschaltet werden können, die Retusche liefert dann dasselbe Ergebnis wie der Schalter.
2. Bei Free oder Plus ist das Zeichen ein Merkmal, das Google dem Plan vorenthält. Die Retusche umgeht es dann. Sauberer wäre, das Bild mit einem Pro- oder Ultra-Konto und abgeschaltetem Zeichen neu zu erzeugen oder das Zeichen im Bild zu lassen.
3. Die Google-Nutzungsbedingungen sind vor einer Freigabe selbst zu lesen, insbesondere der Abschnitt zu erzeugten Inhalten und die Richtlinie zur verbotenen Nutzung.

### Punkt 2: Radio LoRa, LR-Kürzel und Frequenz 97.5

Im Bild stehen die Buchstaben LR und die Frequenz 97.5. Der Entwurf unten ist zum Anpassen und Versenden durch die verantwortliche Person gedacht. Er sagt offen, dass ein NFT nicht zurückgerufen werden kann, weil die Zustimmung sonst später nicht tragfähig ist.

```
Betreff: Anfrage um schriftliche Zustimmung: Kürzel LR und Frequenz 97.5 in einem Kunstwerk

Liebes Team von Radio LoRa

ich bin DJ Jesse Jay und gestalte bei euch die Sendung Blue Dimension (donnerstags 00:00 bis 06:00). Ich habe ein Pixel-Mosaik mit dem Titel "97.5" gestaltet. Es zeigt die Frequenz 97.5, die Buchstaben LR, ein Sendemast-, Kassetten-, Vinyl- und Mikrofonmotiv sowie Zürcher Bauten. Es ist ein Hommage-Werk und kein offizielles Produkt von Radio LoRa.

Ich möchte das Werk als Einzelstück (NFT, Edition 1/1) in meiner Kollektion "Blue Dimension Genesis" veröffentlichen und verkaufen. Dafür bitte ich um eure schriftliche Zustimmung zu Folgendem:

1. Die Buchstaben LR und die Frequenz 97.5 dürfen als Bestandteil dieses einen Werks verwendet werden.
2. Das Werk darf verkauft, auf meiner Website djjessejay.ch, auf NFT-Marktplätzen und in sozialen Medien gezeigt und weiterverkauft werden. Bei Weiterverkäufen erhalte ich eine Beteiligung von 7,5 Prozent.
3. Die Zustimmung gilt einfach (nicht exklusiv) und ohne zeitliche Begrenzung. Ich weise ausdrücklich darauf hin, dass ein einmal verkauftes NFT nicht zurückgerufen werden kann. Die Datei auf einem dezentralen Speicher und der Verweis in der Blockchain bleiben bestehen.
4. Es werden keine Rechte an Namen, Logo oder Marke von Radio LoRa übertragen. In der Beschreibung des Werks halte ich fest, dass es kein offizielles Produkt von Radio LoRa ist. Ich erwecke nicht den Eindruck, dass Radio LoRa das Werk herausgibt oder empfiehlt.

Wenn ihr einverstanden seid, bestätigt das bitte per E-Mail mit Name, Funktion und Datum, oder mit der unten stehenden Gegenzeichnung. Falls ihr Auflagen habt (Wortlaut im Beschrieb, Verzicht auf einzelne Verwendungen), teilt sie mir bitte mit. Ich passe das Werk oder den Text an.

Herzlichen Dank und liebe Grüsse
[Name]
DJ Jesse Jay, Blue Dimension
[Kontakt]

Gegenzeichnung Radio LoRa
Ort, Datum: ______________________
Name, Funktion: ______________________
Unterschrift: ______________________
```

Wenn die Antwort vorliegt, trägt die verantwortliche Person den Punkt in `collection.json` als `done` ein und legt die Bestätigung (E-Mail oder Scan) ausserhalb des öffentlichen Repos ab, mit einem Verweis in der `note`.

## Release-Ablauf, wenn alle Punkte geschlossen sind

1. Status des Tokens in `collection.json` von `hold` auf `mint` setzen.
2. `make metadata-strict`, danach `make pin`.
3. `setBaseURI(ipfs://<neue METADATA_CID>/metadata/)` und `mint(<to>, 8)` beziehungsweise `mint(<to>, 9)`.
4. `freezeMetadata()` erst, wenn beide Wave-II-IDs gemintet sind.
