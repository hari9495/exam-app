import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="hero">
      <div className="wrap" style={{ display: 'block' }}>
        <h1>We could not find that page.</h1>
        <p className="lede">The link may be old. Start from the home page or the price list.</p>
        <div className="btn-row" style={{ marginTop: 32 }}>
          <Link className="btn btn-primary" href="/">Go to the home page</Link>
          <Link className="btn btn-secondary" href="/pricing/">See the price list</Link>
        </div>
      </div>
    </section>
  );
}
