// Stufengrößen der Bloom-Pyramide: jede Stufe halbiert, nie unter 2 px.
export function mipSizes(width, height, levels) {
  const sizes = [];
  for (let i = 0; i < levels; i++) {
    width = Math.max(2, width >> 1);
    height = Math.max(2, height >> 1);
    sizes.push([width, height]);
  }
  return sizes;
}
