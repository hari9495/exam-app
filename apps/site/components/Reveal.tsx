'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

// Sections below the hero fade up once as they scroll into view (DESIGN-SYSTEM §7). Without JS, or with
// reduced motion, everything is simply shown.
export function Reveal() {
  const path = usePathname();
  useEffect(() => {
    const els = document.querySelectorAll('.reveal:not(.in)');
    if (!('IntersectionObserver' in window)) return els.forEach((e) => e.classList.add('in'));
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }),
      { rootMargin: '0px 0px -8% 0px' },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [path]);
  return null;
}
