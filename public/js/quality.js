// Grafikstufen. "auto" wählt auf der Quest die sparsame Stufe.
export const PRESETS = {
  low:    { tex: 256, grass: 2600,  grassDist: 18, cards: 12, farCards: 6,  lod: 17, shadow: 2048, follow: false, post: false, ao: false, detail: 0.35, clouds: 3 },
  medium: { tex: 512, grass: 11000, grassDist: 36, cards: 26, farCards: 9,  lod: 38, shadow: 2048, follow: true,  post: true,  ao: false, detail: 0.8, clouds: 4 },
  high:   { tex: 512, grass: 22000, grassDist: 50, cards: 38, farCards: 11, lod: 55, shadow: 3072, follow: true,  post: true,  ao: true,  detail: 1,   clouds: 5 },
  ultra:  { tex: 1024, grass: 36000, grassDist: 70, cards: 52, farCards: 14, lod: 80, shadow: 4096, follow: true, post: true,  ao: true,  detail: 1.5, clouds: 6 }
};
export function quality(name) {
  const auto = /OculusBrowser|Quest|Android/i.test(navigator.userAgent) ? 'low' : 'high';
  return { name: PRESETS[name] ? name : auto, ...PRESETS[PRESETS[name] ? name : auto] };
}
