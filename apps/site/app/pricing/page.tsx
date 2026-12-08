import type { Metadata } from 'next';
import Link from 'next/link';
import { PAID_EXTRAS } from '../../lib/content';
import { formatMoney, PRODUCTS } from '../../lib/price';
import { PriceCalculator } from '../../components/PriceCalculator';
import { Cta } from '../../components/Cta';
import { Compare } from '../../components/Compare';
import { Faq } from '../../components/Faq';

export const metadata: Metadata = {
  title: 'Pricing: ₹96 a person a month, every feature included',
  alternates: { canonical: '/pricing/' },
  description: 'One public price list: ₹96 ($1) a month for each employee or recruiter seat, and ₹96 for each test attempt. Every feature included, no 50-person minimum.',
};

// Billing policies the team applies (founder answers in compare-summary.md). Only what is true today; automatic
// trial expiry, late-payment rules and attempt reservations are left out until the app enforces them (truth audit, 8 Dec 2026).
const BILLING = [
  { q: 'Who counts as an employee?', a: 'Each active employee in YukthiX HR. Someone who leaves counts until the end of the month of their last working day.' },
  { q: 'Who needs a recruiter seat?', a: 'People who run hiring day to day in YukthiX Hire. Hiring managers and interviewers do not need a seat.' },
  { q: 'How is a test attempt counted?', a: 'Each candidate taking a test once is one test attempt. Sending invitations costs nothing.' },
  { q: 'Can we change our numbers?', a: 'Add more at any time. If you pay monthly, you can lower your numbers from the next month. If you pay yearly, you can lower them at renewal.' },
  { q: 'Is there a trial?', a: 'YukthiX HR has a 30-day trial you can start on your own, with no card and no limit on employees. If you need longer, ask us: we can extend it once, by up to 14 days. For YukthiX Hire and YukthiX Assess, book a call and we will set them up with you.' },
  { q: 'Can the price change?', a: 'We tell you 90 days before any price rise. A published price is never edited, and price cuts apply straight away.' },
  { q: 'Can we leave and take our data?', a: 'Yes. A System Admin can export your company’s records at any time. There is no exit fee.' },
  { q: 'Is GST included?', a: 'No. GST, or the tax where you are, is added on top of these prices.' },
];

export default function Pricing() {
  return (
    <>
      <section className="hero">
        <div className="wrap" style={{ display: 'block' }}>
          <h1 style={{ maxWidth: '14em' }}>₹96 a person. One public price list.</h1>
          <p className="lede">₹96 a month for each employee or recruiter seat, and ₹96 for each test attempt. $1 outside India. The price list is the same for every company, and every feature of a product is included. You pay for the people you have: there is no 50-person minimum, only the small monthly minimum below.</p>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0, borderTop: 0 }}>
        <div className="wrap table-scroll">
          <table className="price-table">
            <caption className="skip">Price list</caption>
            <thead>
              <tr><th scope="col">Product</th><th scope="col">You pay for</th><th scope="col">India</th><th scope="col">Outside India</th><th scope="col">Monthly minimum</th></tr>
            </thead>
            <tbody>
              {PRODUCTS.map((p) => (
                <tr key={p.key}>
                  <th scope="row"><Link href={`/${p.key}/`}>{p.name}</Link></th>
                  <td>Each {p.unit}{p.key === 'assess' ? '' : ', a month'}</td>
                  <td><strong className="num">₹96</strong></td>
                  <td><strong className="num">$1</strong></td>
                  <td className="num">{formatMoney(p.min.INR, 'INR')} / {formatMoney(p.min.USD, 'USD')}</td>
                </tr>
              ))}
              <tr>
                <th scope="row">YukthiX Analytics</th>
                <td colSpan={4}>Included with every product</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="section tint">
        <div className="wrap">
          <div className="head reveal">
            <h2>Work out your price</h2>
            <p>Change the numbers. The total uses our published price list.</p>
          </div>
          <PriceCalculator />
        </div>
      </section>

      <Compare />

      <section className="section tint" id="extras">
        <div className="wrap split">
          <div>
            <h2>What costs extra</h2>
            <p className="lede" style={{ marginTop: 20 }}>A short list. No feature of a product is on it. SMS and WhatsApp messages go through your own provider, which bills you for them.</p>
          </div>
          <ul className="plain-list">
            {PAID_EXTRAS.map((x) => <li key={x}>{x}</li>)}
          </ul>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="head reveal"><h2>How billing works</h2></div>
          <Faq items={BILLING} />
        </div>
      </section>

      <Cta title="Still have a billing question?" body="The calculator above shows your monthly amount. For anything it does not answer, book a 30-minute call." />
    </>
  );
}
