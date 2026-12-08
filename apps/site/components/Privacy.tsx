import type { ReactNode } from 'react';
import { Database, FileCheck2, Headset, History, ScanEye, Sparkles } from 'lucide-react';
import { PRIVACY } from '../lib/content';

const ICONS = { database: Database, support: Headset, consent: FileCheck2, retention: History, ai: Sparkles, log: ScanEye } as const;

// The DPDP privacy cards, shown on the home page and the security page.
export function Privacy({ children }: { children?: ReactNode }) {
  return (
    <section className="section" id="privacy">
      <div className="wrap">
        <div className="head reveal">
          <span className="eyebrow">Privacy, DPDP Act</span>
          <h2>Privacy built in, not bolted on</h2>
          <p>Designed around India’s DPDP Act, so every company’s records, consent and evidence stay protected by default.</p>
        </div>
        <div className="cards three">
          {PRIVACY.map((x) => {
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
