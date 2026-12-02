'use client';

import { useContext } from 'react';
import { useRouter } from 'next/navigation';
import { formatDate } from '@yukthix/ui';
import { MobileGrowthScreen, type LiveMobileGrowth } from '@yukthix/ui/frame';
import type { PipSummary } from '@yukthix/ui/performance';
import { YxNavContext } from '../../../../../lib/yx-shell';
import { usePerf } from '../../../../../lib/yx-performance';
import { navHref, usePhoneLanding } from '../../../../../lib/yx-phone';

// Me › Growth (2993): on a phone, a hub of Goals, Reviews (Performance home lists the reviews to do), an improvement
// plan (only for someone who has an open one) and 1:1s. Each row only when its page is in the person's menu; on a desk,
// Performance home.
export default function YxMeGrowthPage() {
  const router = useRouter();
  const phone = usePhoneLanding('/yx/performance');
  const { nav } = useContext(YxNavContext);
  const goals = navHref(nav, 'goals');
  const home = navHref(nav, 'perf-home');
  const ones = navHref(nav, 'one-on-ones');
  // My own plans (the API lists only mine with view=mine; a proposed or declined plan is not shown to the person).
  const pips = usePerf<PipSummary[]>('/pips?view=mine', Boolean(goals) && phone === true);
  if (!phone) return null;
  const open = (pips.data ?? []).find((p) => p.status === 'active' || p.status === 'extended');
  const rows: LiveMobileGrowth['rows'] = [
    ...(goals ? [{ id: 'goals' as const, title: 'Goals', sub: 'Your goals and check-ins', href: goals }] : []),
    ...(home ? [{ id: 'reviews' as const, title: 'Reviews', sub: 'Reviews and feedback to do', href: home }] : []),
    ...(open ? [{ id: 'pip' as const, title: 'Improvement plan', sub: `${formatDate(new Date(`${open.startsOn}T00:00:00`))} to ${formatDate(new Date(`${open.endsOn}T00:00:00`))} with ${open.manager}`, href: `/yx/performance/pips/${encodeURIComponent(open.id)}` }] : []),
    ...(ones ? [{ id: 'one-on-ones' as const, title: '1:1s', sub: 'With your manager or your team', href: ones }] : []),
  ];
  return <MobileGrowthScreen live={{ rows, state: goals && pips.isLoading ? 'loading' : 'ready', onNavigate: (href) => router.push(href) }} />;
}
