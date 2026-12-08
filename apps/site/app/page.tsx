import Link from 'next/link';
import { ArrowRight, Check, Database, ShieldCheck, UserRound } from 'lucide-react';
import type { Metadata } from 'next';
import { PRODUCTS, SITE_URL, TRIAL_URL, VALUES } from '../lib/content';
import { formatMoney, productMonthly } from '../lib/price';
import { greytHrLikeForLike, greytHrRecruit } from '../lib/compare';
import { TickList } from '../components/Tick';
import { Cta } from '../components/Cta';
import { Privacy } from '../components/Privacy';

export const metadata: Metadata = { alternates: { canonical: '/' } };

// The price sheet is a worked example with the real price list, not a mock-up.
const EXAMPLE = { employees: 48, recruiters: 2 };


// Structured data so search engines show the company, its products and the published price.
const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#org`,
      name: 'YukthiX',
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/icon.svg`,
      slogan: 'Everything. Included.',
      areaServed: 'IN',
      brand: PRODUCTS.map((p) => ({ '@type': 'Brand', name: p.name })),
    },
    { '@type': 'WebSite', '@id': `${SITE_URL}/#site`, name: 'YukthiX', url: `${SITE_URL}/`, publisher: { '@id': `${SITE_URL}/#org` }, inLanguage: 'en-IN' },
    ...PRODUCTS.map((p) => ({
      '@type': 'SoftwareApplication',
      name: p.name,
      description: p.descriptor,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web, Android, iOS',
      url: `${SITE_URL}/${p.slug}/`,
      publisher: { '@id': `${SITE_URL}/#org` },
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
      <section className="hero home">
        <div className="wrap">
          <h1>Everything. Included.</h1>
          <p className="lede">HR, payroll, hiring and assessment on one platform. ₹96 a person a month for the people you have, with every feature switched on. No 50-person minimum, no add-on modules.</p>
          <div className="btn-row">
            <Link className="btn btn-primary" href="/contact/">Book a demo</Link>
            <a className="btn btn-secondary" href={TRIAL_URL}>Start a 30-day trial</a>
          </div>
          <p className="hero-note">No card needed. You start paying from the day you go live. Outside India, $1 a person a month.</p>
        </div>
        <div className="tray-wrap">
          <div className="tray">
            <img
              className="shot"
              src="/screens/hr-home.webp"
              alt="YukthiX home for an HR manager: requests needing action, today's attendance, attendance exceptions, employees not ready for payroll, due dates and this week's joiners. Sample company and names."
              width={1600}
              height={1000}
              fetchPriority="high"
            />
          </div>
        </div>
      </section>

      <section className="section" id="products">
        <div className="wrap">
          <div className="head reveal">
            <span className="eyebrow">Products</span>
            <h2>Three products on one employee record</h2>
            <p>Use one or all three. They share the same employee records, the same rules and the same sign-in, so nothing is typed twice.</p>
          </div>
          <div className="cards three">
            {PRODUCTS.map((p) => (
              <article className="card reveal" key={p.slug}>
                <img className="art" src={p.art} alt="" width={115} height={110} loading="lazy" />
                <h3>{p.name}</h3>
                <p>{p.descriptor}</p>
                <TickList items={p.groups.map((g) => g.items[0])} />
                <div className="more">
                  <Link href={`/${p.slug}/`} className="btn btn-secondary" aria-label={`Explore ${p.name}`}>
                    Explore <ArrowRight size={16} aria-hidden />
                  </Link>
                </div>
              </article>
            ))}
          </div>
          <p className="muted" style={{ marginTop: 28, textAlign: 'center' }}>YukthiX Analytics comes with every product: headcount, attrition, hiring and payroll reports, and dashboards you build yourself.</p>
        </div>
      </section>

      <section className="section" id="ask">
        <div className="wrap">
          <div className="head reveal">
            <span className="eyebrow">Ask YukthiX</span>
            <h2>An assistant that does the work, and waits for you</h2>
            <p>Ask how something works, or ask it to get something ready: leave, an attendance fix, a help desk request or an expense claim. It prepares it from your own records, and nothing happens until you press Confirm.</p>
          </div>
          <div className="convo reveal" role="img" aria-label="Example chat: an employee asks Ask YukthiX to apply casual leave, and it prepares a leave request card with Confirm and Change buttons.">
            <div className="row">
              <span className="person" aria-hidden><UserRound size={16} /></span>
              <span className="chip">How many casual leave days do I have left?</span>
            </div>
            <div className="row right">
              <div className="bubble">You have 5 casual leave days left this year. Policy LV-02, version 3.</div>
            </div>
            <div className="row">
              <span className="person" aria-hidden><UserRound size={16} /></span>
              <span className="chip">Apply casual leave from 12 to 15 January</span>
            </div>
            <div className="row">
              <span className="orb" aria-hidden />
              <span className="muted" style={{ fontSize: '0.9375rem' }}>I have prepared it. Check it and press Confirm.</span>
            </div>
            <div className="action-card">
              <strong>Apply casual leave</strong>
              <dl>
                <dt>Dates</dt><dd>12 to 15 Jan 2027, 4 days</dd>
                <dt>Approver</dt><dd>Your manager</dd>
                <dt>Balance after</dt><dd>1 day</dd>
              </dl>
              <div className="btn-row" aria-hidden>
                <span className="btn btn-primary">Confirm</span>
                <span className="btn btn-secondary">Change</span>
              </div>
            </div>
          </div>
          <p className="convo-note reveal">It never approves, pays or changes settings, and it never shows pay figures. Your company decides whether it is switched on.</p>
        </div>
      </section>

      <section className="section" id="price">
        <div className="wrap split" style={{ alignItems: 'center' }}>
          <div className="reveal">
            <span className="eyebrow">One public price</span>
            <h2>₹96 a person. Nothing else to buy.</h2>
            <p className="lede" style={{ marginTop: 24 }}>The same price list for every company, with every feature switched on. Here is a 48-person company that also hires.</p>
            <div className="btn-row" style={{ marginTop: 32 }}>
              <Link className="btn btn-secondary" href="/pricing/">See the price list <ArrowRight size={16} aria-hidden /></Link>
            </div>
          </div>
          <figure className="sheet fill reveal" style={{ margin: 0 }} aria-labelledby="sheet-cap">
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
              Payroll, PF, ESI, TDS, attendance, leave, performance and more.
            </div>
          </figure>
        </div>
      </section>

      <section className="section" id="compliance">
        <div className="wrap">
          <div className="head reveal">
            <span className="eyebrow">Built for India</span>
            <h2>Indian payroll first</h2>
            <p>PF, ESI, professional tax, TDS, bonus and full and final settlement are part of every payroll run, not an extra module.</p>
          </div>
          <div className="cards three">
            <article className="card center reveal">
              <img className="art" src="/art/pf.jpg" alt="" width={130} height={130} loading="lazy" />
              <h3>PF and ESI</h3>
              <p>Contributions worked out in every run, with the challan and return files from the same run.</p>
            </article>
            <article className="card center reveal">
              <img className="art" src="/art/pt.jpg" alt="" width={130} height={130} loading="lazy" />
              <h3>Professional tax and TDS</h3>
              <p>State professional tax slabs and income tax with both regimes, and Form 16 at year end.</p>
            </article>
            <article className="card center reveal">
              <img className="art" src="/art/esi.jpg" alt="" width={130} height={130} loading="lazy" />
              <h3>Checks before every run</h3>
              <p>Missing bank details, unusual changes and open attendance are flagged before you approve.</p>
            </article>
          </div>
          <div className="trust reveal">
            <span><ShieldCheck size={22} aria-hidden /> A payroll log that cannot be rewritten</span>
            <span><Database size={22} aria-hidden /> Each company’s data kept separate</span>
          </div>
        </div>
      </section>

      <Privacy>
        <p className="convo-note reveal"><Link href="/security/">How we protect pay, bank and test data</Link></p>
      </Privacy>

      <section className="section" id="values">
        <div className="wrap">
          <div className="head reveal">
            <span className="eyebrow">How we work</span>
            <h2>Six promises</h2>
            <p>They decide how YukthiX is built and sold.</p>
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

      <Cta title="Now launching for Indian companies" />
    </>
  );
}
