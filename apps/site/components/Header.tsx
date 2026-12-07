'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SIGN_IN_URL } from '../lib/content';

const NAV = [
  { href: '/hr/', label: 'HR' },
  { href: '/hire/', label: 'Hire' },
  { href: '/assess/', label: 'Assess' },
  { href: '/pricing/', label: 'Pricing' },
  { href: '/security/', label: 'Security' },
  { href: '/about/', label: 'About' },
];

export function Wordmark() {
  // shortcut: text wordmark until the commissioned logo (LOGO-DESIGN-BRIEF.md) is delivered.
  return (
    <Link href="/" className="wordmark" aria-label="YukthiX home">
      Yukthi<span>X</span>
    </Link>
  );
}

export function Header() {
  const path = usePathname();
  const links = NAV.map((n) => (
    <Link key={n.href} href={n.href} aria-current={path === n.href || path === n.href.slice(0, -1) ? 'page' : undefined}>
      {n.label}
    </Link>
  ));
  return (
    <header className="header">
      <div className="wrap">
        <Wordmark />
        <nav className="nav" aria-label="Main">{links}</nav>
        <div className="header-actions">
          <a className="btn btn-secondary" href={SIGN_IN_URL}>Sign in</a>
          <Link className="btn btn-primary" href="/contact/">Book a demo</Link>
        </div>
        {/* key on path closes the menu after a link is followed */}
        <details className="menu" key={path}>
          <summary>Menu</summary>
          <nav className="menu-panel" aria-label="Main">
            {links}
            <a className="btn btn-secondary" href={SIGN_IN_URL}>Sign in</a>
            <Link className="btn btn-primary" href="/contact/">Book a demo</Link>
          </nav>
        </details>
      </div>
    </header>
  );
}
