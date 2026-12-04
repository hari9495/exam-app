import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const dynamic = 'force-static';

const size = { width: 1200, height: 630 };
// The build runs in apps/site; npm hoists the font package to this app or the repo root.
const plexDir = ['.', '../..'].map((up) => join(process.cwd(), up, 'node_modules/@fontsource/ibm-plex-sans/files')).find((d) => existsSync(d))!;
const plex = (file: string) => readFileSync(join(plexDir, file));

// The card shown when a link to the site is shared on WhatsApp, LinkedIn or X. Built once, at build time.
export function GET() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, background: '#ffffff', color: '#0b1220', borderTop: '16px solid #3B5FE3', fontFamily: 'Plex' }}>
        <div style={{ fontSize: 40, fontWeight: 600, display: 'flex' }}>
          <span>Yukthi</span>
          <span style={{ color: '#3B5FE3' }}>X</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 96, fontWeight: 600, letterSpacing: -3 }}>Everything. Included.</div>
          <div style={{ fontSize: 36, color: '#5b6778', marginTop: 16 }}>HR, payroll, hiring and assessment. Every feature, one price.</div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Plex', data: plex('ibm-plex-sans-latin-600-normal.woff'), weight: 600 },
        { name: 'Plex', data: plex('ibm-plex-sans-latin-400-normal.woff'), weight: 400 },
      ],
    },
  );
}
