import type { Metadata } from 'next';

// Answer 3310 (1): an outside link to one article or policy. Never indexed; the link is never sent on as a referrer.
export const metadata: Metadata = { title: 'Shared with you', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default function YxShareLayout({ children }: { children: React.ReactNode }) {
  return children;
}
