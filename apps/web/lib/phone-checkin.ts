// Phone check-in (answer 3221): helpers for the phone's page and the laptop's QR code.

/** The phone's link: the token rides in the fragment, so it is never sent to a server in a request line or a log. */
export const phoneCheckinLink = (origin: string, token: string) => `${origin}/phone-check-in#t=${encodeURIComponent(token)}`;

export const tokenFromHash = (hash: string): string | null => {
  const t = new URLSearchParams(hash.replace(/^#/, '')).get('t');
  return t && t.length >= 20 ? t : null;
};

/**
 * How sharp a photo is: the variance of the Laplacian of its grey levels (RGBA pixels). A blurry ID card scores low; the
 * phone page asks for another photo below BLUR_MIN instead of sending one nobody can read.
 */
export function sharpness(rgba: Uint8ClampedArray, width: number, height: number): number {
  if (width < 3 || height < 3) return 0;
  const grey = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) grey[i] = 0.299 * rgba[i * 4]! + 0.587 * rgba[i * 4 + 1]! + 0.114 * rgba[i * 4 + 2]!;
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const lap = grey[i - width]! + grey[i + width]! + grey[i - 1]! + grey[i + 1]! - 4 * grey[i]!;
      sum += lap;
      sumSq += lap * lap;
      n++;
    }
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

/** Below this an ID photo is too blurry to read (tuned on phone photos of cards at arm's length). */
export const BLUR_MIN = 60;
