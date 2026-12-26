// Steelpan-Stimme als Daten: Grundton, Oktave, Duodezime (so werden Pans gestimmt).
// Die leicht verstimmte Oktave erzeugt die Schwebung, die den Ton "glitzern" lässt.
export function steelpanPartials(hz) {
  return [
    { hz, level: 1, decay: 0.7 },
    { hz: hz * 2, level: 0.55, decay: 0.45 },
    { hz: hz * 2.008, level: 0.25, decay: 0.55 },
    { hz: hz * 3, level: 0.3, decay: 0.25 },
    { hz: hz * 4.02, level: 0.1, decay: 0.12 },
  ];
}

export const BEND_CENTS = 35; // Anschlag startet etwas höher und fällt ein
