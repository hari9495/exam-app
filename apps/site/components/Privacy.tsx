import type { ReactNode } from 'react';
import { Database, FileCheck2, Headset, History, ScanEye, Sparkles } from 'lucide-react';
import { PRIVACY } from '../lib/content';

const ICONS = { database: Database, support: Headset, consent: FileCheck2, retention: History, ai: Sparkles, log: ScanEye } as const;

// The DPDP privacy cards, shown on the home page and the security page.
export function Privacy({ children, limit }: { children?: ReactNode; limit?: number }) {
  return (
    <section className="section" id="privacy">
      <div className="wrap">
        <div className="head reveal">
          <span className="eyebrow">Privacy</span>
          <h2>What happens to your people’s data</h2>
          <p>Designed around India’s Digital Personal Data Protection Act. Here is what that means in the product.</p>
        </div>
        <div className="cards three">
          {PRIVACY.slice(0, limit).map((x) => {
            const Icon = ICONS[x.icon];
            return (
              <article className="card reveal" key={x.title}>
                <span className="icon" aria-hidden><Icon size={20} /></span>
                <h3>{x.title}</h3>
                <p>{x.body}</p>
              </article>
            );
          })}
        </div>
        {children}
      </div>
    </section>
  );
}
