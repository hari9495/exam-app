import type { Metadata } from 'next';
import Link from 'next/link';
import { SWITCH_PAGES } from '../../lib/switch';
import { SwitchSteps } from '../../components/SwitchSteps';
import { Cta } from '../../components/Cta';

export const metadata: Metadata = {
  title: 'Switch to YukthiX',
  description: 'Bring your employees, payroll history, leave balances and candidates from greytHR, Keka, Zoho People, Freshteam or a spreadsheet, with every row checked before it is saved.',
  alternates: { canonical: '/switch/' },
};

export default function SwitchHub() {
  return (
    <>
      <section className="hero">
        <div className="wrap" style={{ display: 'block' }}>
          <h1 style={{ maxWidth: '14em' }}>Switch to YukthiX in four steps</h1>
          <p className="lede">Export from the software you use today, then bring it in with the import tools in YukthiX. Tell us what you use when you book a demo, and we will go through your files with you.</p>
        </div>
      </section>
      <section className="section">
        <div className="wrap"><SwitchSteps /></div>
      </section>
      <section className="section">
        <div className="wrap">
          <div className="head reveal"><h2>Moving from a product you know</h2></div>
          <div className="cards">
            {SWITCH_PAGES.map((p) => (
              <Link key={p.slug} href={`/switch/${p.slug}/`} className="card reveal card-link">
                <h3>From {p.vendor}</h3>
                <p>{p.intro}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <Cta title="Bring your data with you" body="Start a 30-day trial and import your employees on your own, with no card. Or book a 30-minute call and we will go through your files with you." />
    </>
  );
}
