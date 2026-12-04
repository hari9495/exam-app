import Link from 'next/link';

export function Cta({ title = 'Start with one product, or all three', body = 'See YukthiX with your own policies in a 30-minute call. A 30-day trial follows, no card needed.' }: { title?: string; body?: string }) {
  return (
    <section className="cta">
      <div className="wrap reveal">
        <div>
          <h2>{title}</h2>
          <p>{body}</p>
        </div>
        <Link className="btn btn-inverse" href="/contact/">Book a demo</Link>
      </div>
    </section>
  );
}
