import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { PRODUCTS, SITE_URL, trialUrl, type Product } from '../lib/content';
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
  const others = PRODUCTS.filter((x) => x.slug !== slug);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: p.name,
    description: p.intro,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web, Android, iOS',
    url: `${SITE_URL}/${slug}/`,
    publisher: { '@type': 'Organization', name: 'YukthiX', url: `${SITE_URL}/` },
    offers: { '@type': 'Offer', price: '96', priceCurrency: 'INR', description: `Per ${p.unit} per month, every feature included` },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <section className="hero">
        <div className="wrap">
          <div>
            <span className="eyebrow">{p.name}</span>
            <h1>{p.headline}</h1>
            <p className="lede">{p.intro}</p>
            <div className="price-line">
              <strong className="num">₹96</strong>
              <span className="muted">per {p.unit} a month, every feature included. Minimum {formatMoney(min.INR, 'INR')} a month.</span>
            </div>
            <div className="btn-row">
              <a className="btn btn-primary" href={trialUrl(slug)}>Start a 30-day trial</a>
              <Link className="btn btn-secondary" href="/contact/">Book a demo</Link>
            </div>
          </div>
          <img src={p.art} alt="" width={420} height={420} style={{ justifySelf: 'center', mixBlendMode: 'multiply', borderRadius: 24 }} fetchPriority="high" />
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="screen-tray">
            <Screen {...p.screen} />
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="head reveal">
            <span className="eyebrow">What is included</span>
            <h2>All of it, at the one price</h2>
            <p>There is nothing on this list you pay extra to switch on.</p>
          </div>
          <div className="groups">
            {p.groups.map((g) => (
              <div key={g.title} className="reveal">
                {g.art ? <img className="art" src={g.art} alt="" width={100} height={96} loading="lazy" /> : null}
                <h3>{g.title}</h3>
                <TickList items={g.items} className="" />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="head reveal">
            <span className="eyebrow">Why teams choose it</span>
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

      <section className="section">
        <div className="wrap">
          <div className="head reveal">
            <span className="eyebrow">Works together</span>
            <h2>One platform, one employee record</h2>
            <p>Add another product whenever you need it. Same sign-in, same records, same rules.</p>
          </div>
          <div className="cards">
            {others.map((o) => (
              <article className="card reveal" key={o.slug}>
                <img className="art" src={o.art} alt="" width={115} height={110} loading="lazy" />
                <h3>{o.name}</h3>
                <p>{o.descriptor}</p>
                <div className="more">
                  <Link href={`/${o.slug}/`} className="btn btn-secondary" aria-label={`Explore ${o.name}`}>
                    Explore <ArrowRight size={16} aria-hidden />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <Cta title={`See ${p.name} with your own policies`} trialHref={trialUrl(slug)} />
    </>
  );
}
