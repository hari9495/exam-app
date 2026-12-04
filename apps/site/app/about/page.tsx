import type { Metadata } from 'next';
import { VALUES } from '../../lib/content';
import { Cta } from '../../components/Cta';

export const metadata: Metadata = {
  title: 'About',
  alternates: { canonical: '/about/' },
  description: 'YukthiX gives companies of any size the HR, hiring and assessment tools that only large companies could afford.',
};

export default function About() {
  return (
    <>
      <section className="hero">
        <div className="wrap split" style={{ alignItems: 'start' }}>
          <h1>Every company deserves good HR tools.</h1>
          <div style={{ display: 'grid', gap: 20 }}>
            <p className="lede" style={{ margin: 0 }}>YukthiX gives companies of any size the HR, hiring and assessment tools that only large companies could afford.</p>
            <p>YukthiX HR, YukthiX Hire and YukthiX Assess run on one platform, with every feature included at $1 a person a month. Companies set their own rules, keep their data, and can leave with everything at any time.</p>
            <p>We are building it in India, for Indian companies first and then for companies everywhere.</p>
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
            YukthiX comes from <i>yukti</i>, the Sanskrit word for reason, strategy and skill, and X, the unknown that stands for every product still to come and for the multiplier we want to be for the companies that use us. Smart strategy, for every company.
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
