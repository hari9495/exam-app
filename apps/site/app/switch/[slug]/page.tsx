import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TRIAL_URL } from '../../../lib/content';
import { formatMoney } from '../../../lib/price';
import { CHECKED, findSwitch, SWITCH_PAGES } from '../../../lib/switch';
import { SwitchSteps } from '../../../components/SwitchSteps';
import { Cta } from '../../../components/Cta';

export const dynamicParams = false;
export const generateStaticParams = () => SWITCH_PAGES.map((p) => ({ slug: p.slug }));

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = findSwitch((await params).slug);
  if (!p) return {};
  return { title: `Switch from ${p.vendor} to YukthiX`, description: `${p.title}. ${p.intro}`, alternates: { canonical: `/switch/${p.slug}/` } };
}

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
        <div className="wrap">
          <div className="head reveal">
            <h2>Bring your {p.vendor} data with you</h2>
            <p>Export from {p.vendor} as CSV or Excel. Tell us what you use today when you book a demo, and we will go through your files with you.</p>
          </div>
          <SwitchSteps />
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
