import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TRIAL_URL } from '../../../lib/content';
import { formatMoney } from '../../../lib/price';
import { CHECKED, findSwitch, SWITCH_PAGES } from '../../../lib/switch';
import { TickList } from '../../../components/Tick';
import { Cta } from '../../../components/Cta';

export const dynamicParams = false;
export const generateStaticParams = () => SWITCH_PAGES.map((p) => ({ slug: p.slug }));

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = findSwitch((await params).slug);
  if (!p) return {};
  return { title: `Switch from ${p.vendor}`, description: `${p.title}. ${p.intro}`, alternates: { canonical: `/switch/${p.slug}/` } };
}

// What every move brings across, from the app's own import tools.
const MOVES = [
  'Employees: export them as CSV or Excel, upload, and match your columns. Every row is checked before anything is saved. Up to 500 people per file, and you can save and finish later.',
  'Payroll history: year-to-date balances, past payslip lines and previous-employer Form 12B, with a check before your first payroll run.',
  'Leave balances: set opening balances in the balance grid. Each entry is recorded with a reason.',
  'Candidates: upload them as CSV into YukthiX Hire.',
];

const inr = (n: number) => formatMoney(n, 'INR');

export default async function SwitchPage({ params }: Props) {
  const p = findSwitch((await params).slug);
  if (!p) notFound();
  return (
    <>
      <section className="hero">
        <div className="wrap" style={{ display: 'block' }}>
          <h1 style={{ maxWidth: '16em' }}>{p.title}</h1>
          <p className="lede">{p.intro}</p>
          <div className="btn-row">
            <a className="btn btn-primary" href={TRIAL_URL}>Start a 30-day trial</a>
            <Link className="btn btn-secondary" href="/contact/">Book a demo</Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="head reveal"><h2>What changes</h2></div>
          <dl className="deflist">
            {p.facts.map((f) => (
              <div key={f.title} className="reveal"><dt>{f.title}</dt><dd>{f.body}</dd></div>
            ))}
          </dl>
        </div>
      </section>

      {p.prices && (
        <section className="section tint">
          <div className="wrap">
            <div className="head reveal"><h2>What you would pay</h2><p>{p.prices.caption}.</p></div>
            <div className="table-scroll reveal">
              <table className="price-table compare">
                <caption className="skip">{p.prices.caption}</caption>
                <thead>
                  <tr><th scope="col">Employees</th><th scope="col" className="amt">YukthiX</th><th scope="col" className="amt">{p.prices.them}</th></tr>
                </thead>
                <tbody>
                  {p.prices.rows.map((r) => (
                    <tr key={r.n}>
                      <th scope="row" className="num">{r.n}</th>
                      <td className="amt num"><strong>{inr(r.yukthix)}</strong></td>
                      <td className="amt num">{inr(r.them)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="compare-notes reveal">{p.prices.note}</p>
          </div>
        </section>
      )}

      <section className={p.prices ? 'section' : 'section tint'}>
        <div className="wrap split">
          <div>
            <h2>What moves over</h2>
            <p className="lede" style={{ marginTop: 20 }}>Export from {p.vendor} and bring it in with the import tools in YukthiX. Tell us what you use today when you book a demo, and we will go through your files with you.</p>
          </div>
          <TickList items={MOVES} className="ticks one" />
        </div>
      </section>

      <section className="section" style={{ paddingTop: 48, paddingBottom: 48 }}>
        <div className="wrap">
          <p className="muted" style={{ fontSize: '0.875rem', maxWidth: '48em' }}>
            Sources, checked on {CHECKED}:{' '}
            {p.sources.map((s, i) => (
              <span key={s.url}>{i > 0 && ', '}<a href={s.url} rel="nofollow noopener">{s.label}</a></span>
            ))}
            . Their prices and products may have changed since. {p.vendor} is a trademark of its owner; YukthiX is not connected with it.
          </p>
        </div>
      </section>

      <Cta title={`Bring your ${p.vendor} data across`} />
    </>
  );
}
