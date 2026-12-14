import { BLUR_MIN, phoneCheckinLink, sharpness, tokenFromHash } from './phone-checkin';

const image = (w: number, h: number, px: (x: number, y: number) => number) => {
  const a = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = px(x, y);
      a.set([v, v, v, 255], (y * w + x) * 4);
    }
  return a;
};

describe('phone check-in helpers (answer 3221)', () => {
  it('the token rides in the fragment and reads back', () => {
    const t = 'a'.repeat(43);
    const link = phoneCheckinLink('https://app.example.test', t);
    expect(link).toBe(`https://app.example.test/phone-check-in#t=${t}`);
    expect(tokenFromHash(new URL(link).hash)).toBe(t);
  });

  it('negative: no token, or a short one, reads as none', () => {
    expect(tokenFromHash('')).toBeNull();
    expect(tokenFromHash('#t=abc')).toBeNull();
  });

  it('a sharp card edge scores high; a flat (blurred) one scores under the bar', () => {
    const sharp = image(40, 40, (x, y) => ((x >> 2) + (y >> 2)) % 2 === 0 ? 0 : 255);
    const flat = image(40, 40, (x) => 100 + x);
    expect(sharpness(sharp, 40, 40)).toBeGreaterThan(BLUR_MIN);
    expect(sharpness(flat, 40, 40)).toBeLessThan(BLUR_MIN);
    expect(sharpness(new Uint8ClampedArray(8), 2, 1)).toBe(0);
  });
});
