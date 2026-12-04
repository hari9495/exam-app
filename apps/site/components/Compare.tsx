import { CHECKED_ON, GREYTHR, HRONE, hireRows, hrRows } from '../lib/compare';
import { formatMoney } from '../lib/price';

const inr = (n: number) => formatMoney(n, 'INR');
const times = (them: number, us: number) => `${(them / us).toFixed(1)}×`;

function Table({ caption, unit, rows, them }: { caption: string; unit: string; rows: { n: number; yukthix: number; greythr: number }[]; them: string }) {
  return (
    <div className="table-scroll reveal">
      <table className="price-table compare">
        <caption>{caption}</caption>
        <thead>
          <tr><th scope="col">{unit}</th><th scope="col" className="amt">YukthiX</th><th scope="col" className="amt">{them}</th><th scope="col" className="amt">Times more</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.n}>
              <th scope="row" className="num">{r.n}</th>
              <td className="amt num"><strong>{inr(r.yukthix)}</strong></td>
              <td className="amt num">{inr(r.greythr)}</td>
              <td className="amt num">{times(r.greythr, r.yukthix)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Compare() {
  return (
    <section className="section" id="compare">
      <div className="wrap">
        <div className="head reveal">
          <h2>What the same team pays elsewhere</h2>
          <p>Many Indian HR products charge for 50 people even if you have 10, then sells performance, expenses and recruiting as add-ons. Here is the same set of features at list prices, per month, before GST.</p>
        </div>
        <div className="compare-grid">
          <Table caption="HR and payroll, with attendance, performance, expenses and timesheets" unit="Employees" rows={hrRows()} them="greytHR" />
          <Table caption="Recruiting" unit="Recruiters" rows={hireRows()} them="greytHR Recruit" />
        </div>
        <div className="compare-notes reveal">
          <p>
            <strong>How we counted.</strong> greytHR Growth is ₹{GREYTHR.growth.base.toLocaleString('en-IN')} a month for up to {GREYTHR.growth.included} employees and ₹{GREYTHR.growth.perExtra} for each one after. We added
            performance, expenses and timesheets at their lowest listed price, ₹{GREYTHR.addOnsPerPerson} a person in all, for every employee. Recruit is ₹{GREYTHR.recruitPerRecruiter.toLocaleString('en-IN')} per
            recruiter. greytHR Essential, with payroll and leave but no attendance, starts at ₹{GREYTHR.essential.base.toLocaleString('en-IN')} for up to {GREYTHR.essential.included} employees.
          </p>
          <p>
            HROne Basic is ₹{HRONE.basic.base.toLocaleString('en-IN')} a month for up to {HRONE.basic.included} people and ₹{HRONE.basic.perExtra} for each one after. Performance, expenses and recruiting are in
            HROne Enterprise, which has no public price.
          </p>
          <p className="muted">
            Prices from the <a href={GREYTHR.url} rel="nofollow noopener">greytHR</a> and <a href={HRONE.url} rel="nofollow noopener">HROne</a> pricing pages, checked on {CHECKED_ON}. Their prices may
            have changed since. Trademarks belong to their owners.
          </p>
        </div>
      </div>
    </section>
  );
}
