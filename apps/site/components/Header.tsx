'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PRODUCTS, SIGN_IN_URL, TRIAL_URL } from '../lib/content';
import { Mark } from './Mark';

const NAV = [
  { href: '/pricing/', label: 'Pricing' },
  { href: '/switch/', label: 'Switch to YukthiX' },
  { href: '/security/', label: 'Security' },
  { href: '/about/', label: 'About' },
];

export function Wordmark() {
  return (
    <Link href="/" className="wordmark" aria-label="YukthiX home">
      <Mark />
      YukthiX
    </Link>
  );
}

function ProductLinks() {
  return (
    <>
      {PRODUCTS.map((p) => (
        <Link key={p.slug} href={`/${p.slug}/`} className="products-menu-item">
          <span className="products-menu-name">{p.name}</span>
          <span className="products-menu-desc">{p.menuLine}</span>
        </Link>
      ))}
    </>
  );
}

export function Header() {
  const path = usePathname();
  const current = (href: string) => (path === href || path === href.slice(0, -1) ? 'page' : undefined);
  const onProduct = PRODUCTS.some((p) => path.startsWith(`/${p.slug}`));
  const links = NAV.map((n) => (
    <Link key={n.href} href={n.href} aria-current={current(n.href)}>{n.label}</Link>
  ));
  return (
    <header className="header">
      <div className="wrap">
        <Wordmark />
        <nav className="nav" aria-label="Main">
          {/* key on path closes the menu after a link is followed */}
          <details className="products" key={`p${path}`}>
            <summary aria-current={onProduct ? 'page' : undefined}>Products</summary>
            <div className="products-menu"><ProductLinks /></div>
          </details>
          {links}
        </nav>
        <div className="header-actions">
          <a className="link" href={SIGN_IN_URL}>Sign in</a>
          <a className="btn btn-primary" href={TRIAL_URL}>Start a 30-day trial</a>
        </div>
        <details className="menu" key={path}>
          <summary>Menu</summary>
          <nav className="menu-panel" aria-label="Main">
            <ProductLinks />
            {links}
            <a href={SIGN_IN_URL}>Sign in</a>
            <a className="btn btn-primary" href={TRIAL_URL}>Start a 30-day trial</a>
            <Link className="btn btn-secondary" href="/contact/">Book a demo</Link>
          </nav>
        </details>
      </div>
    </header>
  );
}
