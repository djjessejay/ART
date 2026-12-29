// Bühnenmaße je Format. Weltkoordinaten; die Ausgabegröße skaliert nur noch.
export const LAYOUTS = {
  landscape: {
    width: 1280, height: 720,
    center: { x: 640, y: 240 },
    metatrons: [{ x: 265, y: 240 }, { x: 1015, y: 240 }],
    galaxies: [{ x: 1140, y: 120 }, { x: 140, y: 560 }],
    bars: { y: 430, rise: 70, span: 820, step: 54 },
    launchers: [{ x: 90, y: 620 }, { x: 1190, y: 620 }],
    title: { baseline: 642, social: 592 },
  },
  portrait: {
    width: 720, height: 1280,
    center: { x: 360, y: 430 },
    metatrons: [{ x: 160, y: 140 }, { x: 560, y: 140 }],
    galaxies: [{ x: 600, y: 715 }, { x: 110, y: 1180 }],
    bars: { y: 780, rise: 100, span: 640, step: 44 },
    launchers: [{ x: 60, y: 1000 }, { x: 660, y: 1000 }],
    // Oberhalb von 80 % Höhe: darunter liegen bei 9:16-Playern Text und Knöpfe.
    title: { baseline: 960, social: 960 },
  },
};
