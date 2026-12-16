// Builds the bundled offline check-in page into www/ (run before `cap sync`; YX_APP_ORIGIN as for capacitor.config).
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { appConfig } from '../config.mjs';

const app = new URL(appConfig(process.env).server.url).origin;
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
await build({
  entryPoints: [here('./main.tsx')],
  bundle: true,
  outfile: here('../www/offline.js'),
  format: 'iife',
  target: ['chrome109', 'safari16'],
  minify: true,
  sourcemap: false,
  jsx: 'automatic',
  define: { YX_APP_ORIGIN: JSON.stringify(app), 'process.env.NODE_ENV': '"production"' },
  loader: { '.svg': 'dataurl', '.png': 'dataurl' },
  logLevel: 'error',
  // The page stays small: no web fonts (the phone's own font is used offline) and no date-picker styles (unused here).
  plugins: [
    {
      name: 'leave-out',
      setup(b) {
        b.onResolve({ filter: /^@fontsource\/|^react-day-picker\/style\.css$/ }, (a) => ({ path: a.path, namespace: 'leave-out' }));
        b.onLoad({ filter: /.*/, namespace: 'leave-out' }, () => ({ contents: '', loader: 'css' }));
      },
    },
  ],
});
console.log(`offline page built for ${app}`);
