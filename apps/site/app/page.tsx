import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import type { Metadata } from 'next';
import { PRODUCTS, SITE_URL, TRIAL_URL, VALUES } from '../lib/content';
import { formatMoney, productMonthly } from '../lib/price';
import { greytHrLikeForLike, greytHrRecruit } from '../lib/compare';
import { TickList } from '../components/Tick';
import { Cta } from '../components/Cta';
import { Screen } from '../components/Screen';

export const metadata: Metadata = { alternates: { canonical: '/' } };

// The hero sheet is a worked example with the real price list, not a mock-up.
const EXAMPLE = { employees: 48, recruiters: 2 };

// Structured data so search engines show the name, what it is and the published price.
const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', name: 'YukthiX', url: SITE_URL, slogan: 'Everything. Included.' },
    ...PRODUCTS.map((p) => ({
      '@type': 'SoftwareApplication',
      name: p.name,
      description: p.descriptor,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web, Android, iOS',
      url: `${SITE_URL}/${p.slug}/`,
      offers: { '@type': 'Offer', price: '96', priceCurrency: 'INR', description: `Per ${p.unit} per month, every feature included` },
    })),
  ],
};

export default function Home() {
  const hr = productMonthly('hr', EXAMPLE.employees, 'INR');
  const hire = productMonthly('hire', EXAMPLE.recruiters, 'INR');
  const elsewhere = greytHrLikeForLike(EXAMPLE.employees) + greytHrRecruit(EXAMPLE.recruiters);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD).replace(/</g, '\\u003c') }} />
      <section className="hero">
        <div className="wrap">
          <div>
            <h1>Everything. Included.</h1>
            <p className="lede">HR, payroll, hiring and assessment on one platform. ₹96 a person a month for the people you have, with every feature switched on. No 50-person minimum, no add-on modules.</p>
            <div className="btn-row">
              <a className="btn btn-primary" href={TRIAL_URL}>Start a 30-day trial</a>
              <Link className="btn btn-secondary" href="/contact/">Book a demo</Link>
            </div>
            <p className="hero-note">No card needed. You start paying from the day you go live. Outside India, $1 a person a month.</p>
          </div>

          <figure className="sheet fill" style={{ margin: 0 }} aria-labelledby="sheet-cap">
            <div className="sheet-head">
              <strong id="sheet-cap">A 48-person company</strong>
              <span className="muted">per month</span>
            </div>
            <table>
              <thead>
                <tr><th scope="col">Product</th><th scope="col">Count</th><th scope="col" className="amt">Amount</th></tr>
              </thead>
              <tbody>
                <tr><td>YukthiX HR</td><td className="num">{EXAMPLE.employees} employees</td><td className="amt num">{formatMoney(hr, 'INR')}</td></tr>
                <tr><td>YukthiX Hire</td><td className="num">{EXAMPLE.recruiters} recruiters</td><td className="amt num">{formatMoney(hire, 'INR')}</td></tr>
                <tr><td>YukthiX Analytics</td><td>—</td><td className="amt">Included</td></tr>
              </tbody>
              <tfoot>
                <tr><td colSpan={2}>Total, before GST</td><td className="amt num">{formatMoney(hr + hire, 'INR')}</td></tr>
                <tr className="elsewhere">
                  <td colSpan={2}><Link href="/pricing/#compare">greytHR for the same, at list prices</Link></td>
                  <td className="amt num">{formatMoney(elsewhere, 'INR')}</td>
                </tr>
              </tfoot>
            </table>
            <div className="sheet-foot">
              <Check size={14} className="check draw" aria-hidden style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} />
              Payroll, PF, ESI, TDS, attendance, leave, performance and more. Nothing else to buy.
            </div>
          </figure>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="head reveal">
            <h2>Three products on one employee record</h2>
            <p>Use one or all three. They share the same employee records, the same rules and the same sign-in, so nothing is typed twice.</p>
          </div>
          {PRODUCTS.map((p) => (
            <div className="product-row reveal" key={p.slug}>
              <div>
                <h3>{p.name}</h3>
                <p className="desc">{p.descriptor}</p>
              </div>
              <TickList items={p.groups.flatMap((g) => g.items.slice(0, 2)).slice(0, 6)} />
              <Link href={`/${p.slug}/`} className="btn btn-secondary" aria-label={`Explore ${p.name}`}>
                Explore <ArrowRight size={16} aria-hidden />
              </Link>
            </div>
          ))}
          <p className="muted" style={{ marginTop: 24 }}>YukthiX Analytics comes with every product: headcount, attrition, hiring and payroll reports, and dashboards you build yourself.</p>
        </div>
      </section>

      <section className="section tint">
        <div className="wrap">
          <div className="head reveal">
            <h2>The first screen an HR manager sees</h2>
            <p>What needs a decision today, attendance, payroll readiness and who joins this week, for a 248-person sample company.</p>
          </div>
          <Screen
            src="/screens/hr-home.webp"
            alt="YukthiX home for an HR manager: a list of requests needing action, today's attendance with clock-out, counts of attendance exceptions and employees not ready for payroll, due dates and this week's joiners."
            caption="Every request waiting on you, with its due date. Sample company and names."
          />
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="head reveal">
            <h2>How we work with you</h2>
            <p>Six promises that decide how YukthiX is built and sold.</p>
          </div>
          <dl className="deflist">
            {VALUES.map((v) => (
              <div key={v.title} className="reveal">
                <dt>{v.title}</dt>
                <dd>{v.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="section tint">
        <div className="wrap split">
          <div>
            <h2>Built for Indian payroll first</h2>
            <p className="lede" style={{ marginTop: 20 }}>PF, ESI, professional tax, TDS, bonus and full and final settlement are part of every payroll run, not an extra module.</p>
          </div>
          <TickList
            className="ticks one"
            items={[
              'Checks before every run: missing bank details, unusual changes, open attendance',
              'Arrears calculated when a change is backdated',
              'Form 16 and bank transfer files from the same run',
              'A tamper-evident log of every payroll change',
              'Your leave, attendance and pay policies as settings, not code',
            ]}
          />
        </div>
      </section>

      <Cta />
    </>
  );
}
