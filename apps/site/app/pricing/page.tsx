import type { Metadata } from 'next';
import Link from 'next/link';
import { PAID_EXTRAS } from '../../lib/content';
import { formatMoney, PRODUCTS } from '../../lib/price';
import { PriceCalculator } from '../../components/PriceCalculator';
import { TickList } from '../../components/Tick';
import { Cta } from '../../components/Cta';
import { Compare } from '../../components/Compare';

export const metadata: Metadata = {
  title: 'Pricing',
  alternates: { canonical: '/pricing/' },
  description: 'One published price: ₹96 ($1) per employee, recruiter seat or test attempt a month. Every feature included, no 50-person minimum, no add-on modules.',
};

export default function Pricing() {
  return (
    <>
      <section className="hero">
        <div className="wrap" style={{ display: 'block' }}>
          <h1 style={{ maxWidth: '14em' }}>₹96 a person. Everything included.</h1>
          <p className="lede">₹96 a month for each employee, recruiter seat or test attempt. $1 outside India. There is one price list, it is public, and it is the same for every company. You pay for the people you have, with no 50-person minimum.</p>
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
                  <td>Each {p.unit}</td>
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
            <p>Change the numbers. The total uses the same price list we bill from.</p>
          </div>
          <PriceCalculator />
        </div>
      </section>

      <Compare />

      <section className="section tint">
        <div className="wrap split">
          <div>
            <h2>What costs extra</h2>
            <p className="lede" style={{ marginTop: 20 }}>Only things that cost us money every time you use them, or services from partners. Never a feature.</p>
          </div>
          <TickList items={PAID_EXTRAS} className="ticks one" />
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="head reveal"><h2>The fine print, in plain words</h2></div>
          <dl className="deflist">
            <div><dt>How the numbers work</dt><dd>You choose how many employees, recruiter seats and test attempts a month you pay for. When you reach a number, you can buy more on the spot and carry on. Extra bought mid-month is charged only for the days left in that month. Nothing already running ever stops: employees keep their pay and attendance, and a candidate in a test finishes it.</dd></div>
            <div><dt>Who uses a seat</dt><dd>An employee who leaves counts until the end of the month of their last working day. In YukthiX Hire, only recruiters use a seat. Hiring managers and interviewers do not.</dd></div>
            <div><dt>Test attempts</dt><dd>Sending invitations is free. Each open invitation keeps a place in the month’s attempts, so a candidate you invited can always take the test. Cancel an invitation and its place comes back. Unused attempts do not carry over to the next month.</dd></div>
            <div><dt>Changing your numbers</dt><dd>Buy more at any time. Lower your numbers from the next month. There is no yearly lock-in.</dd></div>
            <div><dt>Trial</dt><dd>30 days with no card and no limit on employees, recruiters or tests, so you can try it with your real company. Live bank files, statutory filings and bulk SMS or WhatsApp wait until you switch on. You start paying when you switch a product on. Need longer? You can extend once, by 14 days. If you do not switch on, the account becomes read-only for 30 days, with full export, and then your data is deleted. We remind you before that happens.</dd></div>
            <div><dt>Late payment</dt><dd>You get 15 days’ grace after a bill is due. After that the account becomes read-only, but payroll still runs, so your employees are paid. If the bill is still unpaid 15 days later, the account is paused.</dd></div>
            <div><dt>Price changes</dt><dd>We tell you 90 days before any price rise. Price cuts apply straight away.</dd></div>
            <div><dt>Leaving</dt><dd>Export all your data at any time, even while a bill is unpaid. No exit fee.</dd></div>
            <div><dt>Support</dt><dd>Included: business hours, longer hours on payroll days, and round the clock for outages. Priority Support is an add-on.</dd></div>
            <div><dt>Taxes</dt><dd>GST, or the tax where you are, is added on top of these prices.</dd></div>
          </dl>
        </div>
      </section>

      <Cta title="Questions about your price?" body="Tell us your headcount and how you hire. We will send the exact monthly amount." />
    </>
  );
}
