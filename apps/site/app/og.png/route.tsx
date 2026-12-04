import { ImageResponse } from 'next/og';

export const dynamic = 'force-static';

const size = { width: 1200, height: 630 };


// The card shown when a link to the site is shared on WhatsApp, LinkedIn or X.
export function GET() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, background: '#ffffff', color: '#0b1220', borderTop: '16px solid #3B5FE3' }}>
        <div style={{ fontSize: 40, fontWeight: 600, display: 'flex' }}>
          <span>Yukthi</span><span style={{ color: '#3B5FE3' }}>X</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 96, fontWeight: 600, letterSpacing: -3 }}>Everything. Included.</div>
          <div style={{ fontSize: 36, color: '#5b6778', marginTop: 16 }}>HR, payroll, hiring and assessment. ₹96 a person a month.</div>
        </div>
      </div>
    ),
    size,
  );
}
