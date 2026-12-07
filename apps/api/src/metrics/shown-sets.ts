// Report builder part 3 (differencing, report-builder-design.md §5.3): the people a figure result counted, as a
// fixed-size sketch, so a viewer never sees two results whose people differ by fewer than the company's minimum (the
// "all minus one person" trick: subtract the two figures and one person's value shows).
//
// Each employee id is first hashed with a per-company key (never stored); the hash picks one of 256 buckets and gives a
// 32-bit value. A bucket keeps its count and the sum of its values (mod 2^32). Two sets with an equal bucket are, but for
// a 2^-32 chance, equal in that bucket; a bucket that differs needs at least |count difference| changed people, or 2
// when the counts match (one out, one in). The sum over buckets is a lower bound on the people who differ, so a pair
// is refused when that bound is under the minimum; a large change spread over many buckets is never mistaken for a
// small one, and a small change is never under-counted as zero.
export const BUCKETS = 256;
const CELL = 6; // u16 count + u32 sum

/** The sketch of a set of keyed hashes (hex strings, at least 10 hex digits each). */
export function sketchOf(hashes: Iterable<string>): Buffer {
  const b = Buffer.alloc(BUCKETS * CELL);
  for (const h of hashes) {
    const i = parseInt(h.slice(0, 2), 16) * CELL;
    b.writeUInt16BE((b.readUInt16BE(i) + 1) & 0xffff, i);
    b.writeUInt32BE((b.readUInt32BE(i + 2) + parseInt(h.slice(2, 10), 16)) >>> 0, i + 2);
  }
  return b;
}

/** At least how many people are in one set and not the other (0: the same people). */
export function apartAtLeast(a: Buffer, b: Buffer): number {
  let n = 0;
  for (let i = 0; i < BUCKETS * CELL; i += CELL) {
    const ca = a.readUInt16BE(i);
    const cb = b.readUInt16BE(i);
    if (ca === cb && a.readUInt32BE(i + 2) === b.readUInt32BE(i + 2)) continue;
    n += ca === cb ? 2 : Math.abs(ca - cb);
  }
  return n;
}

/** Two results that may not both be shown: different people, but fewer than `min` of them. */
export const tooClose = (a: Buffer, b: Buffer, min: number) => {
  const d = apartAtLeast(a, b);
  return d > 0 && d < min;
};
