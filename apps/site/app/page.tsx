import Link from 'next/link';
import { ArrowRight, UserRound } from 'lucide-react';
import type { Metadata } from 'next';
import { PRODUCTS, SITE_URL, TRIAL_URL, VALUES } from '../lib/content';
import { formatMoney, productMonthly } from '../lib/price';
import { CHECKED_ON, greytHrLikeForLike, greytHrRecruit } from '../lib/compare';
import { SWITCH_PAGES } from '../lib/switch';
import { Cta } from '../components/Cta';
import { Privacy } from '../components/Privacy';
import { SwitchSteps } from '../components/SwitchSteps';
import { Faq } from '../components/Faq';

export const metadata: Metadata = { alternates: { canonical: '/' } };

// The price sheet is a worked example with the real price list, not a mock-up.
const EXAMPLE = { employees: 48, recruiters: 2 };

const AUDIENCE = [
  { title: 'Founders', body: 'One public price, and no bill for seats you do not have.' },
  { title: 'HR and payroll teams', body: 'Checks before every payroll run, and leave, attendance and pay policies you set yourself.' },
  { title: 'Staffing firms', body: 'Client requirements, submissions and a client portal for feedback in YukthiX Hire.' },
];

// Each answer matches the pricing page and built code (truth audit, 8 Dec 2026).
const FAQ = [
  { q: 'Is there a trial?', a: 'Yes. YukthiX HR has a 30-day trial you can start on your own, with no card. For YukthiX Hire and YukthiX Assess, book a 30-minute call and we will set them up with you.' },
  { q: 'Is there a minimum?', a: 'Each product has a small monthly minimum: ₹499 for YukthiX HR (up to 5 employees), and ₹999 each for YukthiX Hire and YukthiX Assess. There is no 50-person minimum.' },
  { q: 'What costs extra?', a: 'A short list: AI use beyond fair use (or bring your own AI key), custom connections and customisation work, and Priority Support. No feature of a product is on it.' },
  { q: 'Can we leave and take our data?', a: 'Yes. A System Admin can export your company’s records at any time, and there is no exit fee.' },
  { q: 'Can the price change?', a: 'We tell you 90 days before any price rise. A published price is never edited, and price cuts apply straight away.' },
  { q: 'Where does YukthiX work?', a: 'YukthiX is built for Indian companies, with Indian payroll rules. Outside India the price is $1 a person a month; talk to us to start.' },
];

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
      description: p.cardLine,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      url: `${SITE_URL}/${p.slug}/`,
      publisher: { '@id': `${SITE_URL}/#org` },
      offers: { '@type': 'Offer', price: '96', priceCurrency: 'INR', description: `₹96 for each ${p.unit}, every feature included` },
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
          <span className="eyebrow">Everything. Included.</span>
          <h1>HR, payroll and hiring for Indian companies, on one employee record</h1>
          <p className="lede">₹96 a month for each employee, with every feature included. You pay for the people you have: there is no 50-person minimum, and no feature is sold separately.</p>
          <div className="btn-row">
            <a className="btn btn-primary" href={TRIAL_URL}>Start a 30-day trial</a>
            <Link className="btn btn-secondary" href="/contact/">Book a demo</Link>
          </div>
          <p className="hero-note">30-day trial of YukthiX HR, no card needed. Minimum ₹499 a month. Outside India, $1 a person.</p>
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
            <h2>Three products on one employee record</h2>
            <p>Use one or all three, with one sign-in. More products will join on the same record.</p>
          </div>
          <div className="cards three">
            {PRODUCTS.map((p) => (
              <article className="card reveal" key={p.slug}>
                <img className="art" src={p.art} alt="" width={115} height={110} loading="lazy" />
                <h3>{p.name}</h3>
                <p>{p.cardLine}</p>
                <div className="more">
                  <Link href={`/${p.slug}/`} className="btn btn-secondary">
                    See {p.name} <ArrowRight size={16} aria-hidden />
                  </Link>
                </div>
              </article>
            ))}
          </div>
          <p className="muted" style={{ marginTop: 28, textAlign: 'center' }}>YukthiX Analytics comes with every product: headcount, attrition, hiring and payroll reports, and a report builder with scheduled reports.</p>
        </div>
      </section>

      <section className="section" id="audience">
        <div className="wrap">
          <div className="head reveal"><h2>Who it is for</h2></div>
          <div className="audience-grid">
            {AUDIENCE.map((a) => (
              <div className="audience-col reveal" key={a.title}>
                <h3>{a.title}</h3>
                <p>{a.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="payroll">
        <div className="wrap">
          <div className="head reveal">
            <h2>Indian payroll, in every run</h2>
            <p>PF, ESI, professional tax and TDS are worked out in every payroll run. Bonus and full and final settlement are built in.</p>
          </div>
          <div className="cards three">
            <article className="card reveal">
              <img className="art" src="/art/pf.jpg" alt="" width={115} height={110} loading="lazy" />
              <h3>PF and ESI</h3>
              <p>Contributions worked out in every run, with the PF ECR file and the ESI contribution file from the same run.</p>
            </article>
            <article className="card reveal">
              <img className="art" src="/art/pt.jpg" alt="" width={115} height={110} loading="lazy" />
              <h3>Professional tax and TDS</h3>
              <p>Professional tax slabs for 11 states, income tax under both regimes, and Form 16 Part B at year end.</p>
            </article>
            <article className="card reveal">
              <img className="art" src="/art/checklist.jpg" alt="" width={115} height={110} loading="lazy" />
              <h3>Checks before every run</h3>
              <p>Missing bank details, unusual changes and unresolved attendance are flagged, and a run that pays its approver needs someone else to approve it.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="section" id="ask">
        <div className="wrap">
          <div className="head reveal">
            <span className="eyebrow">Ask YukthiX</span>
            <h2>Answers from your own records</h2>
            <p>Ask how a policy works, or ask about your leave balance, attendance and requests. Ask YukthiX answers from your company’s own records and policies, and says which policy it used.</p>
          </div>
          <div className="convo reveal" role="img" aria-label="Example chat: an employee asks Ask YukthiX about leave, and it answers from the company's leave policy.">
            <div className="row">
              <span className="person" aria-hidden><UserRound size={16} /></span>
              <span className="chip">How many casual leave days do I have left?</span>
            </div>
            <div className="row right">
              <div className="bubble">You have 5 casual leave days left this year. Policy LV-02, version 3.</div>
            </div>
            <div className="row">
              <span className="person" aria-hidden><UserRound size={16} /></span>
              <span className="chip">Can I take half a day?</span>
            </div>
            <div className="row right">
              <div className="bubble">Yes. Your casual leave policy allows half days, so you can pick a half day when you apply.</div>
            </div>
          </div>
          <p className="convo-note reveal">It cannot approve, pay or change anything, and it never shows pay figures. It stays off until your company turns it on.</p>
        </div>
      </section>

      <section className="section" id="price">
        <div className="wrap split" style={{ alignItems: 'center' }}>
          <div className="reveal">
            <span className="eyebrow">Pricing</span>
            <h2>₹96 a person. One public price list.</h2>
            <p className="lede" style={{ marginTop: 24 }}>The same price list for every company, with every feature included. Here is a 48-person company that also hires.</p>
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
                <tr><td>YukthiX Hire</td><td className="num">{EXAMPLE.recruiters} recruiter seats</td><td className="amt num">{formatMoney(hire, 'INR')}<span className="sub">monthly minimum</span></td></tr>
                <tr><td>YukthiX Analytics</td><td>—</td><td className="amt">Included</td></tr>
              </tbody>
              <tfoot>
                <tr><td colSpan={2}>Total, before GST</td><td className="amt num">{formatMoney(hr + hire, 'INR')}</td></tr>
                <tr className="elsewhere">
                  <td colSpan={2}><Link href="/pricing/#compare">greytHR list prices for the same, checked {CHECKED_ON}</Link></td>
                  <td className="amt num">{formatMoney(elsewhere, 'INR')}</td>
                </tr>
              </tfoot>
            </table>
          </figure>
        </div>
      </section>

      <section className="section" id="switch">
        <div className="wrap">
          <div className="head reveal">
            <h2>Switching in four steps</h2>
            <p>Bring your employees, payroll history and leave balances with you.</p>
          </div>
          <SwitchSteps />
          <p className="link-row reveal">
            Guides:
            {SWITCH_PAGES.map((s) => <Link key={s.slug} href={`/switch/${s.slug}/`}>from {s.vendor}</Link>)}
          </p>
        </div>
      </section>

      <Privacy limit={3}>
        <p className="convo-note reveal"><Link href="/security/">All privacy and security controls</Link></p>
      </Privacy>

      <section className="section" id="values">
        <div className="wrap">
          <div className="head reveal"><h2>What we promise</h2></div>
          <ul className="promise-list">
            {VALUES.map((v) => (
              <li className="promise-item reveal" key={v.title}><strong>{v.title}</strong><span>{v.body}</span></li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section" id="faq">
        <div className="wrap">
          <div className="head reveal"><h2>Questions</h2></div>
          <Faq items={FAQ} />
        </div>
      </section>

      <Cta />
    </>
  );
}
