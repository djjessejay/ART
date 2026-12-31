# Wave II: Freigabestand und Vorlagen

Stand: 2026-12-31. Die Werkzeuge setzen keinen Freigabepunkt selbst auf `done` oder `accepted`. Jede Änderung ist eine Eintragung in `collection.json` durch die verantwortliche Person. Dieses Dokument ist keine Rechtsberatung.

## Token 8: Neon Drive

Quelle ist die markenlose Neufassung `11-neon-drive-v2.png`, dasselbe Bild wie P2V-Token 10. Die retuschierte Erstfassung (`00-neon-drive`) ist als `exclude` dokumentiert, weil Kühlergrill und Karosserie weiterhin einem Serienmodell entsprachen.

| Punkt | Zustand | Anmerkung |
|---|---|---|
| Front ohne Emblem, Kühlergrill oder Herstellerform (Neufassung v2) | done | Sichtprüfung am Bild: Lichtleiste statt Grill, kein Emblem, generische Frontform. Keine rechtliche Prüfung. |
| Canva-Nutzungsbedingungen für NFT-Nutzung KI-generierter Inhalte | done | Lesebefund vom 2026-12-31, keine Rechtsberatung, Einzelheiten unten. Die Übernahme auf eigene Verantwortung bei P2V-Token 10 ist davon unabhängig. |

### Punkt: Canva-Nutzungsbedingungen (erledigt)

Das Bild entstand mit dem Canva-Bildgenerator. Gelesen am 2026-12-31 (keine Rechtsberatung), jeweils die Fassung, die an diesem Tag online stand:

- AI Product Terms, Stand 2026-11-30 (https://www.canva.com/policies/ai-product-terms/)
- Terms of Use, gültig ab 2026-12-11 (https://www.canva.com/policies/terms-of-use/)
- Acceptable Use Policy, Stand 2025-08-07 (https://www.canva.com/policies/acceptable-use-policy/)
- Feature-Specific Terms, Stand 2026-12-04 (https://www.canva.com/policies/feature-specific-terms/), ohne Eintrag zur Bildgenerierung

Eigentum und Nutzung:

- 2b: Der Output gehört dem Nutzer ("you own your Output"), ausser er ändert oder enthält Licensed Content aus der Canva-Bibliothek. Für dieses Bild gibt es dazu keinen Hinweis: Das XMP-Feld `Canva:AI-generation-source` nennt `GENERATE_IMAGE`, nicht die Bibliothek.
- 2d: Der Output darf für jeden rechtmässigen Zweck genutzt werden, auf eigenes Risiko. Andere Nutzer können ähnlichen Output erhalten, das Eigentum erstreckt sich nicht auf deren Output.
- NFT, Blockchain, Krypto und Weiterverkauf von Output kommen in keinem der vier Dokumente vor. Es gibt also weder eine Erlaubnis noch ein Verbot, die Bedingungen schweigen dazu.

Auflagen, die für dieses Werk gelten (AI Product Terms 1b):

- Herkunftsangaben nicht entfernen oder verändern, ausdrücklich Metadaten, Wasserzeichen und Labels. Die Quelle `11-neon-drive-v2.png` trägt eine C2PA-Herkunftsangabe, EXIF `Artist: AI generated` und das Canva-XMP-Feld. `prepare_assets.py` übernimmt die Datei für Token 8 byteweise (Operation `copy`). Eine Aufbereitung mit `crop` oder `poster` würde die Angaben verlieren, weil Pillow neu kodiert. `tools/test_manifests.py` lässt das für jede Quelle mit C2PA-Angabe nicht zu.
- Den Output nicht als von Menschen erstellt ausgeben. Die KI-Kennzeichnung steht in den Metadaten jedes Tokens (`properties.ai_disclosure`, Trait `Creation`) und muss bleiben.
- Den Output nicht zum Training oder Destillieren von Modellen verwenden.

Nicht geprüft:

- Ob für das Canva-Konto ein eigener Subscription Agreement gilt. Die AI Product Terms gelten ergänzend zu den Terms of Use "or your applicable subscription agreement".
- Ob an rein maschinell erzeugten Inhalten in der Schweiz oder der EU Urheberrecht besteht (README, Abschnitt 2). Die Bedingungen regeln nur das Verhältnis zu Canva.
- Das abgeleitete P2V-Modell (Token 10, GLB-Datei) trägt die C2PA-Angabe der Bildquelle nicht. Ob 1b auch Ableitungen erfasst, lässt der Wortlaut offen. Die KI-Kennzeichnung steht in den P2V-Metadaten. Für Token 10 gilt weiter die Übernahme durch DJ Jesse Jay vom 2026-12-09.

Damit hat Token 8 keinen offenen Freigabepunkt mehr. Der Rechteinhaber hat Token 8 am 2026-12-31 im Manifest auf `mint` gesetzt. Das Genesis-Gate muss dafür nicht geändert werden, `accepted` wird für Token 8 nicht gebraucht.

## Token 9: 97.5

Zustand der Freigabepunkte:

| Punkt | Zustand |
|---|---|
| Wasserzeichen des Generators entfernt | done |
| Sichtbares Wasserzeichen: Plan des Bildgenerators erlaubt das Abschalten | done |
| Google-Nutzungsbedingungen und Prohibited Use Policy für kommerzielle Nutzung erzeugter Bilder gelesen | done |
| Schriftliche Freigabe von Radio LoRa für LR-Kürzel und Frequenz 97.5 | open |

### Punkt 1: Bildgenerator, Wasserzeichen und Nutzungsbedingungen (erledigt)

Das Bild trug das sichtbare Zeichen "© Gemini Notebook" (Gemini Notebook, früher NotebookLM). Die Retusche (`tools/retouch.py`, `pattern_patch`) entfernt dieses Zeichen. Das Bild entstand laut Rechteinhaber mit Google AI Pro (Angabe vom 2026-12-31).

Wasserzeichen. Google-Hilfe, gelesen am 2026-12-31 (https://support.google.com/gemininotebook/answer/16213268):

- Plantabelle, Zeile "Watermark Removal": ohne Plan Nein, Plus Nein, Pro Ja, Ultra Ja.
- Das sichtbare Zeichen können berechtigte Nutzer mit Pro und Ultra über den Schalter "Visible watermarking" im Profilmenü abschalten. In Indien, Südkorea und Vietnam wird es automatisch gesetzt.
- Mit Pro hätte das Zeichen also beim Erzeugen abgeschaltet werden können. Die Retusche liefert dasselbe Ergebnis wie der Schalter.
- Alle Ausgaben tragen zusätzlich ein unsichtbares SynthID-Wasserzeichen. Es bleibt im Bild. Die Retusche entfernt es nicht und soll es nicht entfernen.

Nutzungsbedingungen. Gelesen am 2026-12-31, keine Rechtsberatung:

- Google Terms of Service, Stand 2026-07-30 (https://policies.google.com/terms): "Some of our services allow you to generate original content. Google won't claim ownership over that content." Ein Verbot der kommerziellen Nutzung erzeugter Inhalte steht nicht darin. Dieselben Bedingungen gelten für Privatpersonen und für geschäftliche Nutzer.
- Beschränkungen in "Don't abuse our services": AI-generierte Inhalte nicht zum Entwickeln von ML-Modellen verwenden, die Dienste nicht nutzen, um Rechte anderer zu verletzen (hier der Radio-LoRa-Punkt unten), und niemanden glauben machen, ein generativer Inhalt stamme von einem Menschen. Die KI-Kennzeichnung steht in jedem Token (`properties.ai_disclosure`, Trait `Creation`) und muss bleiben.
- Generative AI Prohibited Use Policy (https://policies.google.com/terms/generative-ai/use-policy): keine Einschränkung zur kommerziellen Nutzung. Ab 2027-01-05 gilt eine neue Fassung (Vorschau: https://policies.google.com/terms/generative-ai/use-policy/update). Der Punkt zur Herkunft lautet dann nur noch "Misrepresenting the provenance of generated content", der bisherige Zusatz "by claiming it was created solely by a human, in order to deceive" entfällt. Für Token 9 heisst das: Die Kennzeichnung als KI-gestützt bleibt in den Metadaten, im README und im Beschrieb des Werks.
- Die Generative AI Additional Terms of Service gelten seit 2024-05-22 nicht mehr, ausser für Geschäftspartner mit unterschriebenem Vertrag.

Offen bleibt, was keine Bedingung klären kann: ob an rein maschinell erzeugten Inhalten in der Schweiz oder der EU Urheberrecht besteht (siehe README, Abschnitt 2).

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
3. `setBaseURI(ipfs://<neue METADATA_CID>/metadata/)` und `mint(<to>, 9)`. Eine ID, die vor dem ersten Genesis-Deploy auf `mint` steht (heute die 8), mintet das Deploy-Skript mit. `preflight --env` setzt `MINT_COUNT` entsprechend.
4. `freezeMetadata()` erst, wenn beide Wave-II-IDs gemintet sind.
