import type { Metadata } from 'next';
import { VALUES } from '../../lib/content';
import { Cta } from '../../components/Cta';

export const metadata: Metadata = {
  title: 'About',
  alternates: { canonical: '/about/' },
  description: 'YukthiX builds HR, hiring and assessment products for Indian companies, on one employee record, with one public price list.',
};

export default function About() {
  return (
    <>
      <section className="hero">
        <div className="wrap split" style={{ alignItems: 'start' }}>
          <h1>HR software for companies of every size, at one public price.</h1>
          <div style={{ display: 'grid', gap: 20 }}>
            <p className="lede" style={{ margin: 0 }}>YukthiX is a software company. We build HR, hiring and assessment products that share one employee record.</p>
            <p>Today that is YukthiX HR, YukthiX Hire and YukthiX Assess. Every feature of a product is included in its price: ₹96 a month for each employee in India, $1 outside India. Each company sets its own policies, and its data is kept apart from every other company’s.</p>
            <p>We build in India, for Indian companies first. More products will join on the same record.</p>
          </div>
        </div>
      </section>
      <section className="section tint">
        <div className="wrap split">
          <div>
            <h2>The name</h2>
            <p className="muted" style={{ marginTop: 12 }}>Said YOOK-thee-eks.</p>
          </div>
          <p className="lede" style={{ color: 'var(--ink)' }}>
            YukthiX comes from <i>yukti</i>, the Sanskrit word for reason, strategy and skill, and X, for the products still to come.
          </p>
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <div className="head reveal"><h2>What we stand by</h2></div>
          <dl className="deflist">
            {VALUES.map((v) => (
              <div key={v.title} className="reveal"><dt>{v.title}</dt><dd>{v.body}</dd></div>
            ))}
          </dl>
        </div>
      </section>
      <Cta />
    </>
  );
}
