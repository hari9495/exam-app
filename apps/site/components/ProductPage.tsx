import type { Metadata } from 'next';
import Link from 'next/link';
import { PRODUCTS, TRIAL_URL, type Product } from '../lib/content';
import { formatMoney, PRODUCTS as PRICES } from '../lib/price';
import { TickList } from './Tick';
import { Cta } from './Cta';
import { Screen } from './Screen';

const find = (slug: Product['slug']) => PRODUCTS.find((p) => p.slug === slug)!;

export function productMetadata(slug: Product['slug']): Metadata {
  const p = find(slug);
  return {
    title: p.name,
    description: `${p.name}: ${p.descriptor}. ₹96 ($1) per ${p.unit} a month, every feature included.`,
    alternates: { canonical: `/${slug}/` },
  };
}

export function ProductPage({ slug }: { slug: Product['slug'] }) {
  const p = find(slug);
  const min = PRICES.find((x) => x.key === slug)!.min;
  return (
    <>
      <section className="hero">
        <div className="wrap" style={{ display: 'block' }}>
          <h1>{p.name}</h1>
          <p className="sub">{p.headline}</p>
          <p className="lede">{p.intro}</p>
          <div className="price-line">
            <strong className="num">₹96</strong>
            <span className="muted">per {p.unit} a month, every feature included. Minimum {formatMoney(min.INR, 'INR')} a month{slug === 'assess' ? ' in months with a test' : ''}.</span>
          </div>
          <div className="btn-row">
            <a className="btn btn-primary" href={TRIAL_URL}>Start a 30-day trial</a>
            <Link className="btn btn-secondary" href="/contact/">Book a demo</Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <Screen {...p.screen} />
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="head reveal">
            <h2>What is included</h2>
            <p>All of it, at the one price. There is nothing on this list you pay extra to switch on.</p>
          </div>
          <div className="groups">
            {p.groups.map((g) => (
              <div key={g.title} className="reveal">
                <h3>{g.title}</h3>
                <TickList items={g.items} className="" />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section tint">
        <div className="wrap">
          <div className="head reveal">
            <h2>What you can count on</h2>
          </div>
          <dl className="deflist">
            {p.proof.map((x) => (
              <div key={x.title} className="reveal">
                <dt>{x.title}</dt>
                <dd>{x.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <Cta title={`See ${p.name} with your own policies.`} />
    </>
  );
}
