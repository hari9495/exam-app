// 3011 (nightly clock-moved run; the 2952 sweep's mechanism): when YX_NOW is set, every `new Date()` and
// `Date.now()` in the test process reads as YX_NOW plus the real time passed since start, so tests that hide a
// fixed month or date fail. Loaded as a setup file by web jest and the kit's vitest; does nothing without YX_NOW.
const RealDate = Date;
const target = process.env.YX_NOW ? RealDate.parse(process.env.YX_NOW) : NaN;
if (process.env.YX_NOW && Number.isNaN(target)) throw new Error(`YX_NOW is not a date: ${process.env.YX_NOW}`);
if (!Number.isNaN(target)) {
  const off = target - RealDate.now();
  class ShiftDate extends RealDate {
    constructor(...a) {
      if (a.length === 0) super(RealDate.now() + off);
      else super(...a);
    }
    static now() {
      return RealDate.now() + off;
    }
  }
  globalThis.Date = ShiftDate;
}
