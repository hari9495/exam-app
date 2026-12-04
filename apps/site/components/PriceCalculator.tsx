'use client';

import { useState } from 'react';
import { formatMoney, monthlyTotal, productMonthly, PRODUCTS, type Currency, type ProductKey } from '../lib/price';

export function PriceCalculator() {
  const [currency, setCurrency] = useState<Currency>('INR');
  const [units, setUnits] = useState<Record<ProductKey, string>>({ hr: '50', hire: '2', assess: '0' });
  const n = (k: ProductKey) => Number(units[k] || 0);
  const counts = { hr: n('hr'), hire: n('hire'), assess: n('assess') };
  const total = monthlyTotal(counts, currency);

  return (
    <div className="calc">
      <form onSubmit={(e) => e.preventDefault()} aria-label="Price calculator">
        <div className="field">
          <span id="cur-label" style={{ fontWeight: 500, fontSize: '0.9375rem' }}>Billed in</span>
          <div className="segment" role="group" aria-labelledby="cur-label">
            {(['INR', 'USD'] as const).map((c) => (
              <button key={c} type="button" aria-pressed={currency === c} onClick={() => setCurrency(c)}>
                {c === 'INR' ? 'Rupees (India)' : 'US dollars'}
              </button>
            ))}
          </div>
        </div>
        {PRODUCTS.map((p) => (
          <div className="field" key={p.key}>
            <label htmlFor={`u-${p.key}`}>{p.name}: {p.units}</label>
            <input
              id={`u-${p.key}`}
              type="number"
              inputMode="numeric"
              min={0}
              max={1000000}
              step={1}
              value={units[p.key]}
              onChange={(e) => setUnits({ ...units, [p.key]: e.target.value })}
            />
            <span className="hint">{p.key === 'assess' ? 'Attempts started in a month. Enter 0 if you do not test.' : `Enter 0 if you do not need ${p.name}.`}</span>
          </div>
        ))}
      </form>

      <div className="sheet" aria-live="polite">
        <div className="sheet-head"><strong>Your monthly price</strong><span className="muted">before GST</span></div>
        <table>
          <tbody>
            {PRODUCTS.map((p) => (
              <tr key={p.key}>
                <td>{p.name}</td>
                <td className="amt num">{formatMoney(productMonthly(p.key, counts[p.key], currency), currency)}</td>
              </tr>
            ))}
            <tr><td>YukthiX Analytics</td><td className="amt">Included</td></tr>
          </tbody>
          <tfoot>
            <tr><td>Total a month</td><td className="amt num" style={{ fontSize: '1.375rem' }}><span key={total + currency} className="changed">{formatMoney(total, currency)}</span></td></tr>
          </tfoot>
        </table>
        <div className="sheet-foot">
          {currency === 'INR'
            ? 'GST is added on top. Paying yearly by bank transfer, or monthly by e-NACH, keeps it at this price with no card fee.'
            : 'Any tax that applies where you are is added on top.'}
        </div>
      </div>
    </div>
  );
}
