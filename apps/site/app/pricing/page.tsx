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
            <div><dt>How the numbers work</dt><dd>You choose how many employees, recruiter seats and test attempts a month you pay for. When you reach a number, adding more waits until you buy more. Nothing already running stops: employees keep their pay and attendance, and a candidate in a test finishes it.</dd></div>
            <div><dt>Who uses a seat</dt><dd>Employees who have left stop counting after their last working day. In YukthiX Hire, only recruiters use a seat; hiring managers and interviewers do not.</dd></div>
            <div><dt>Trial</dt><dd>30 days with no card. You start paying from the day you go live.</dd></div>
            <div><dt>Price changes</dt><dd>We tell you 90 days before any price rise. Price cuts apply straight away.</dd></div>
            <div><dt>Leaving</dt><dd>Export all your data at any time. No exit fee.</dd></div>
            <div><dt>Support</dt><dd>Included: business hours, longer hours on payroll days, and round the clock for outages. Priority Support is an add-on.</dd></div>
            <div><dt>Taxes</dt><dd>GST, or the tax where you are, is added on top of these prices.</dd></div>
          </dl>
        </div>
      </section>

      <Cta title="Questions about your price?" body="Tell us your headcount and how you hire. We will send the exact monthly amount." />
    </>
  );
}
