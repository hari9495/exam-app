// Day-edge checks: E2E_FAKE_NOW=2026-12-11T23:50:00+05:30 runs a suite as if the clock read that time (Date only;
// timers stay real and the fake clock keeps moving with real time). Unset, nothing changes. Postgres now() stays real.
if (process.env.E2E_FAKE_NOW) {
  jest.useFakeTimers({
    now: new Date(process.env.E2E_FAKE_NOW),
    advanceTimers: true,
    doNotFake: ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'],
  });
}
