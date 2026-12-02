import { mergeConfig } from 'vitest/config';
import base from './vitest.config.ts';

// 3011: the kit's tests with the clock moved to YX_NOW (the nightly clock-moved run, .github/workflows/nightly-clock.yml).
export default mergeConfig(base, { test: { setupFiles: ['../../scripts/test-clock/shift-clock.cjs'] } });
