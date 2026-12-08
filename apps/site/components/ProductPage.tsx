import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { PRODUCTS, SITE_URL, TRIAL_URL, type Product } from '../lib/content';
import { formatMoney, PRODUCTS as PRICES } from '../lib/price';
import { TickList } from './Tick';
import { Cta } from './Cta';
import { Faq } from './Faq';

const find = (slug: Product['slug']) => PRODUCTS.find((p) => p.slug === slug)!;

// Search titles say what the product is; the brand comes from the layout's title template.
const SEO_TITLE: Record<Product['slug'], string> = {
  hr: 'HR and payroll software for Indian companies',
  hire: 'Recruiting software for teams and staffing firms',
  assess: 'Online tests and proctoring',
};

const perUnit = (p: Product) => (p.slug === 'assess' ? `for each ${p.unit}` : `a month for each ${p.unit}`);

export function productMetadata(slug: Product['slug']): Metadata {
  const p = find(slug);
  return {
    title: `${SEO_TITLE[slug]}: ${p.name}`,
    description: `${p.name}: ${p.descriptor}. ₹96 ($1) ${perUnit(p)}, every feature included.`,
    alternates: { canonical: `/${slug}/` },
  };
}

export function ProductPage({ slug }: { slug: Product['slug'] }) {
  const p = find(slug);
  const min = formatMoney(PRICES.find((x) => x.key === slug)!.min.INR, 'INR');
  const others = PRODUCTS.filter((x) => x.slug !== slug);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: p.name,
    description: p.intro,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: `${SITE_URL}/${slug}/`,
    publisher: { '@type': 'Organization', name: 'YukthiX', url: `${SITE_URL}/` },
    offers: { '@type': 'Offer', price: '96', priceCurrency: 'INR', description: `₹96 ${perUnit(p)}, every feature included` },
  };
  const demo = <Link className={`btn ${p.trial ? 'btn-secondary' : 'btn-primary'}`} href="/contact/">Book a demo</Link>;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <section className="hero home product">
        <div className="wrap">
          <span className="eyebrow">{p.name}</span>
          <h1>{p.headline}</h1>
          <p className="lede">{p.intro}</p>
          <p className="price-note"><strong>₹96</strong> {perUnit(p)}. Every feature included. Minimum {min} a month.</p>
          <div className="btn-row">
            {p.trial ? <a className="btn btn-primary" href={TRIAL_URL}>Start a 30-day trial</a> : null}
            {demo}
          </div>
        </div>
        <div className="tray-wrap">
          <div className="tray">
            <img className="shot" src={p.screen.src} alt={p.screen.alt} width={1600} height={1000} fetchPriority="high" />
          </div>
        </div>
      </section>
      <p className="wrap shot-caption">{p.screen.caption}</p>

      <section className="section">
        <div className="wrap">
          <div className="head reveal">
            <h2>What {p.name} includes</h2>
            <p>Every item here is part of the ₹96. The few things that cost extra are on the <Link href="/pricing/#extras">price list</Link>.</p>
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
          <div className="head reveal"><h2>{p.proofTitle}</h2></div>
          <dl className="deflist three">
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
            <h2>Questions about {p.name}</h2>
          </div>
          <Faq items={p.faq} />
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="head reveal">
            <h2>The other products, on the same employee record</h2>
            <p>One sign-in and one set of records. We add a product to your company when you ask.</p>
          </div>
          <div className="cards">
            {others.map((o) => (
              <article className="card reveal" key={o.slug}>
                <img className="art" src={o.art} alt="" width={115} height={110} loading="lazy" />
                <h3>{o.name}</h3>
                <p>{o.cardLine}</p>
                <div className="more">
                  <Link href={`/${o.slug}/`} className="btn btn-secondary">
                    See {o.name} <ArrowRight size={16} aria-hidden />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {p.trial ? (
        <Cta title="Run your next payroll in the trial" body="30 days with no card and no limit on employees. Or book a 30-minute call and we will set up a salary structure with you." />
      ) : (
        <Cta title={`See ${p.name} with your own process`} body={`Book a 30-minute call and we will set up ${p.name} with you. The self-serve trial covers YukthiX HR today.`} trial={false} />
      )}
    </>
  );
}
