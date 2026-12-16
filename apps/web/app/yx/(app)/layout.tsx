'use client';

import { useLearning } from '../../../lib/yx-learning';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CalendarClock, Languages, Laptop, ShieldCheck, UserCheck } from 'lucide-react';
import { AccessibilityMenu, applyTerms, Button, CommandPalette, InlineAlert, NoticeBar, NotificationCentre, ProfileMenu, ScopePicker, ShortcutHelp, shortcutGroups, Spinner, TermsProvider, ToastProvider, useAccessibility, useCommandPaletteShortcut, useShortcutHelp, useToast, type Terms } from '@yukthix/ui';
import { useAppearance, type MfaStatus } from '@yukthix/ui/auth';
import { AvailabilityState, DesktopFrame, PALETTE_PLACEHOLDER, SCREEN_RAIL, type AreaId } from '@yukthix/ui/frame';
import { AppLockGate, linkLater, useAppLockSetting, useQueueSync, useStoreAppDevice } from '../../../lib/yx-store-app';
import { downForMaintenance } from '../../../lib/yx-availability';
import { ContainedBanner } from '@yukthix/ui/console';
import type { LegalEntity } from '@yukthix/ui/org';
import type { TeamMember } from '@yukthix/ui/workforce';
import { apiFetch } from '../../../lib/api-client';
import { useAuth } from '../../../lib/auth-context';
import { useCurrentUser } from '../../../lib/hooks/useCurrentUser';
import { useMarkAllNotificationsRead, useMarkNotificationRead } from '../../../lib/hooks/useNotifications';
import { useBellItems } from '../../../lib/yx-bell';
import { useYxPalette } from '../../../lib/yx-palette';
import { TourHost } from '../../../lib/yx-tours';
import { AvailabilityBanner, type CurrentIncident } from '@yukthix/ui/desk';
import { decodeJwtPayload } from '../../../lib/jwt';
import { withNextHere } from '../../../lib/safe-next';
import { todayIst, useOrg, useYxPermissions, type Reference } from '../../../lib/yx-org';
import { hiddenToday, hideForToday, localStore } from '../../../lib/yx-notice';
import { usePeople } from '../../../lib/yx-people';
import { useLife } from '../../../lib/yx-lifecycle';
import { ME_SECURITY, accountLinks, pageLink, buildNav, panelOf, samePersonInMenu, withAccount, type NavArea } from '../../../lib/yx-nav';
import { ScopeProvider, YxNavContext, recentMonths, useScope, useWorkspaceCounts } from '../../../lib/yx-shell';
import { DeskHelp } from './desk-help';
import { PhoneFirstRun, usePhoneFirstRun } from './phone-first-run';
import { YxPageHelp } from '../../../lib/yx-access-requests';
import { useWhatsNew } from '../../../lib/yx-whats-new';
import { inCompanyOrder, moduleOfHref, pageOff, type CompanyModule } from '../../../lib/yx-modules';
import { ModuleOff } from './module-off';
import { lastAreaKey, readLastArea, writeLastArea, type LastArea } from '../../../lib/yx-recent';
import { PHONE_TABS, phoneTab, usePhone } from '../../../lib/yx-phone';
import { NextIntlClientProvider } from 'next-intl';
import { YxI18nProvider, type YxLocale } from '@yukthix/ui/i18n';
import { bellText, messagesFor, navLabel } from '../../../lib/yx-i18n';

// Pages outside the menu (a record, a sub-page) still light up their area.
const AREA_BY_PATH: [string, AreaId][] = [['/yx/people', 'people'], ['/yx/time', 'time'], ['/yx/payroll', 'pay'], ['/yx/expenses', 'pay'], ['/yx/hiring', 'hire'], ['/yx/projects', 'projects'], ['/yx/performance', 'performance'], ['/yx/engage', 'engage'], ['/yx/learning', 'learning'], ['/yx/analytics', 'analytics'], ['/yx/desk', 'helpdesk'], ['/yx/contract-labour', 'contract'], ['/yx/settings', 'settings'], ['/yx/admin', 'settings'], ['/yx/support', 'settings']];
const COLLAPSE_KEY = 'yx-panel-collapsed';

/** The employee pay pages payroll's notices show on (answer 3305 (8)). */
const PAY_PAGES = /^\/yx\/me\/(payslips|salary|tax|tax-declarations|declarations|pay|loans|pay-documents|flexible-benefits)(\/|$)/;

export default function YxAppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ScopeProvider>
      {/* "Done" messages are the design system's toasts (5 s); errors stay until closed. */}
      <ToastProvider>
        <Frame>{children}</Frame>
      </ToastProvider>
    </ScopeProvider>
  );
}

// The YukthiX app frame (design audit step 1): the designed DesktopFrame with the live menu, search, bell, scope,
// help and account menu. Links follow the person's grants; the API still checks every call and pages show "no access"
// on a 403. Platform staff outside any company use the platform console (/staff).
function Frame({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() ?? '';
  const qc = useQueryClient();
  const { accessToken, role, actingSuperAdmin, actingOrgName, isLoading, signedOut, logout, switchOutOfOrg, impersonating } = useAuth();
  const me = useCurrentUser();
  const perms = useYxPermissions();
  const { toast } = useToast();
  const appearance = useAppearance();
  // Answers 2330 to 2334: the Accessibility menu's choices are saved on the person's own account, so they follow them
  // to every device. A support or impersonation session keeps them in this browser only: never on someone else's account.
  const ownAccount = !actingSuperAdmin && !impersonating;
  const a11y = useAccessibility({ onSave: ownAccount ? (p) => apiFetch('/users/me', { method: 'PATCH', body: JSON.stringify({ accessibility: p }) }, accessToken ?? undefined) : undefined });
  const savedA11y = ownAccount ? me.data?.accessibility : undefined;
  useEffect(() => {
    a11y.adopt(savedA11y);
    // adopt only when the account's saved choices arrive or change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(savedA11y ?? null)]);
  const { scope, setScope } = useScope();
  // Job history is for HR, and for anyone with an employee record (themselves and their team, P02 §4.3).
  const people = usePeople<unknown[]>('/employees');
  // My team and team probations appear for managers (P02 Q2, M01 §3.10).
  const team = usePeople<{ managerId: string | null; members: TeamMember[] }>('/team');
  // Checklist tasks reach IT, Admin and managers too (founder D1): the menu shows them to whoever has some.
  const myTasks = useLife<{ tasks: unknown[] }>('/lifecycle/my-tasks');
  const myClearance = useLife<{ rows: unknown[] }>('/lifecycle/clearance/mine');
  const firstDays = useLife<{ card: unknown }>('/lifecycle/me/first-30-days');
  // Internal trainers get Learning › Sessions.
  const learningRoles = useLearning<{ trainer: boolean }>('/me/roles');
  const counts = useWorkspaceCounts();
  // Founder answer 511: Interviews shows for anyone on an interview panel (their own interviews; no key needed).
  const myInterviews = useQuery<unknown[]>({ queryKey: ['hiring', '/interviews/mine'], queryFn: () => apiFetch('/hiring/interviews/mine', {}, accessToken ?? undefined), enabled: Boolean(accessToken) && !actingSuperAdmin, retry: false });
  // Staffing desk: its menu group only once the company turned the desk on (asked only by staffing key holders).
  const staffingKeys = perms.has('ats.staffing.manage' as never) || perms.has('ats.staffing.view' as never);
  const staffingDesk = useQuery<{ enabled: boolean }>({ queryKey: ['staffing', '/desk'], queryFn: () => apiFetch('/staffing/desk', {}, accessToken ?? undefined), enabled: Boolean(accessToken) && staffingKeys && !actingSuperAdmin, retry: false });
  // Answer 2001: Hire › Assessments shows once the company has assessments on (asked only by bank writers).
  const bankKeys = perms.has('asmt.bank.manage' as never) || perms.has('question_bank:manage' as never);
  const assessmentsOn = useQuery<{ enabled: boolean }>({ queryKey: ['api', '/question-bank/settings'], queryFn: () => apiFetch('/question-bank/settings', {}, accessToken ?? undefined), enabled: Boolean(accessToken) && bankKeys && !actingSuperAdmin, retry: false });
  // Projects P-1: the menu shows Projects once the company switched it on, to key holders and project managers.
  const projectsOn = useQuery<{ enabled: boolean; canOpen: boolean; lineApprovals?: number; reports?: boolean }>({ queryKey: ['projects', '/status'], queryFn: () => apiFetch('/projects/status', {}, accessToken ?? undefined), enabled: Boolean(accessToken) && !actingSuperAdmin, retry: false });
  // Shares the cache with My security, so the banner clears as soon as a factor is added there.
  // Answer 3086: the custom objects whose records the person may open (People › Records).
  const objects = useQuery<{ key: string; label: string; pluralLabel: string }[]>({ queryKey: ['objects', '/available'], queryFn: () => apiFetch('/objects/available', {}, accessToken ?? undefined), enabled: Boolean(accessToken) && !actingSuperAdmin, retry: false, staleTime: 60_000 });
  const mfa = useQuery<MfaStatus>({ queryKey: ['yx', 'mfa'], queryFn: () => apiFetch('/auth/mfa', {}, accessToken ?? undefined), enabled: Boolean(accessToken) });
  // Answer 948 (C-5): planned maintenance, the day before and during a window. Never blocks anything by itself.
  const availability = useQuery<{ maintenance: { phase: 'upcoming' | 'now'; title: string; startsAt: string; endsAt: string } | null; incident?: CurrentIncident | null }>({ queryKey: ['yx', 'availability'], queryFn: () => apiFetch('/availability', {}, accessToken ?? undefined), enabled: Boolean(accessToken), retry: false, refetchInterval: (q) => (q.state.data?.maintenance?.phase === 'now' ? 60_000 : 15 * 60_000) });
  // T2-G 41 (answer 2746): the company's modules; one that is off leaves the menu and its pages say so.
  const companyModules = useOrg<{ modules: CompanyModule[] }>('/modules');
  const modulesOff = useMemo(() => companyModules.data?.modules?.filter((m) => !m.on).map((m) => m.id) ?? [], [companyModules.data]);
  const moduleOrder = useMemo(() => companyModules.data?.modules?.map((m) => m.id), [companyModules.data]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const phone = usePhone();
  // T2-H (answer 2928): the first-run steps on a person's first phone sign-in (never in a support or acting session).
  const firstRun = usePhoneFirstRun(phone === true && !actingSuperAdmin && !impersonating);
  // Answer 3347: in the store app, a phone not linked for check-in sees the first-run "This phone" step again.
  const storeDevice = useStoreAppDevice();
  const appLockSetting = useAppLockSetting();
  // Answer 3347 (b): the phone's saved check-ins are sent when the app opens, comes back or the network returns.
  useQueueSync();
  const [helpOpen, setHelpOpen] = useState(false);
  // T2-G 84a (answer 2743): the company's own words for department, grade and the rest, on every screen and in the menu.
  // T2-G 84b: and the reader's screen language (Hindi or English; English for every word not yet in Hindi).
  const display = useOrg<{ terms: Terms; locale?: YxLocale }>('/display');
  const terms = display.data?.terms;
  const locale: YxLocale = display.data?.locale === 'hi' ? 'hi' : 'en';
  const messages = useMemo(() => messagesFor(locale), [locale]);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const bellLine = useMemo(() => bellText(locale), [locale]);
  const bell = useBellItems(!actingSuperAdmin, bellLine);
  const contained = useQuery<{ contained: boolean }>({ queryKey: ['yx', 'containment'], queryFn: () => apiFetch('/help/containment', {}, accessToken ?? undefined), enabled: Boolean(accessToken), retry: false, staleTime: 60_000 });
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const [collapsed, setCollapsedState] = useState(false);
  useEffect(() => {
    try {
      setCollapsedState(window.localStorage.getItem(COLLAPSE_KEY) === '1');
    } catch {
      /* private window */
    }
  }, []);
  const setCollapsed = (c: boolean) => {
    setCollapsedState(c);
    try {
      window.localStorage.setItem(COLLAPSE_KEY, c ? '1' : '0');
    } catch {
      /* private window: this visit only */
    }
  };
  useCommandPaletteShortcut(() => setPaletteOpen((o) => !o));
  // Answer 951: "?" (not while typing) lists the shortcuts that work for this person.
  const shortcutHelp = useShortcutHelp();

  const support = actingSuperAdmin;
  // Answer 992: a dot on Help while What's new has unread entries (null when the company turned What's new off).
  const news = useWhatsNew(!support);
  const employee = Boolean(team.data?.managerId);
  const nav = useMemo(
    () =>
      termedNav(terms, locale, buildNav({
        has: (k) => perms.has(k as never),
        role,
        support,
        employee,
        manager: Boolean(team.data?.members.length),
        history: Boolean(people.data?.length),
        clearance: Boolean(myClearance.data?.rows.length),
        tasks: Boolean(myTasks.data?.tasks.length),
        firstDays: Boolean(firstDays.data?.card),
        samePerson: samePersonInMenu(counts.data),
        designated: counts.data?.declarationsDue !== undefined,
        caseTeam: counts.data?.casesOpen !== undefined,
        ethicsDesk: counts.data?.ethicsReports !== undefined,
        icMember: counts.data?.icComplaints !== undefined,
        changesAsked: counts.data?.changesAsked !== undefined,
        pettyCash: counts.data?.pettyCash !== undefined,
        staffing: Boolean(staffingDesk.data?.enabled),
        assessments: Boolean(assessmentsOn.data?.enabled),
        projects: Boolean(projectsOn.data?.canOpen),
        lineApprovals: projectsOn.data?.lineApprovals ?? 0,
        projectReports: Boolean(projectsOn.data?.reports),
        panellist: Boolean(myInterviews.data?.length),
        trainer: Boolean(learningRoles.data?.trainer),
        objects: objects.data,
        modulesOff,
        moduleOrder,
      })),
    // perms.data drives perms.has
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [terms, locale, perms.data, role, support, employee, team.data, people.data, myClearance.data, myTasks.data, firstDays.data, counts.data, staffingDesk.data, assessmentsOn.data, projectsOn.data, myInterviews.data, objects.data, modulesOff, moduleOrder],
  );
  // Ctrl K as designed (PLT-20): Recent, Actions, people, requests and tickets, pages when typed.
  const palette = useYxPalette({ nav: withAccount(nav, { support, employee }), pathname, open: paletteOpen, userId: me.data?.id, orgId: me.data?.organizationId, waiting: counts.data?.approvals, self: employee && !support, help: !support,
    // Answer 1649: desk actions only with the desk keys, never on a support session.
    desk: support ? undefined : { view: perms.has('desk.ticket.view'), work: perms.has('desk.ticket.work') },
    notify: (title, tone) => {
      setPaletteOpen(false);
      toast({ tone: tone === 'error' ? 'error' : 'success', title });
    },
    go: (href) => {
      setPaletteOpen(false); // whatever search opens, the search box closes first (founder, 19 Oct 2026)
      router.push(href);
    },
    openHelp: () => {
      setPaletteOpen(false);
      setHelpOpen(true);
    },
  });
  // Company / period button: people who read the structure, when there is more than one entity; the period for pay.
  const seesEntities = perms.has('org.structure.view') || perms.has('org.settings.manage');
  const entities = useOrg<LegalEntity[]>('/legal-entities', seesEntities);
  // The company list shows the state's name (Karnataka), as designed, not its code.
  const reference = useOrg<Reference>('/reference', seesEntities);
  const stateName = (code?: string | null) => (code ? (reference.data?.states.find((x) => x.code === code)?.name ?? code) : '');
  // The period is for pay, and for the month the HR Home counts (attendance exceptions, joining this month).
  const payPeriods = !support && (perms.has('payroll.run.view') || perms.has('payroll.run.prepare') || perms.has('payroll.run.approve') || perms.has('attendance.view'));

  // MFA notice: before the deadline the person may hide it until tomorrow (founder 20 Oct 2026); after it, it stays.
  const userId = me.data?.id;
  const [mfaHidden, setMfaHidden] = useState(false);
  useEffect(() => setMfaHidden(Boolean(userId) && hiddenToday(localStore(), 'mfa', userId!, todayIst())), [userId]);
  // Answer 3305 (8): payroll's notices on the employee pay pages, until their end day (each can be hidden for the day).
  const onPayPage = PAY_PAGES.test(pathname);
  const payNotices = useQuery<{ id: string; title: string; body: string; tone: 'info' | 'warning'; endsOn: string }[]>({ queryKey: ['payroll', '/me/notices'], queryFn: () => apiFetch('/payroll/me/notices', {}, accessToken ?? undefined), enabled: Boolean(accessToken) && ownAccount && onPayPage, retry: false });
  const [hiddenPay, setHiddenPay] = useState<string[]>([]);


  // T2-F 80 (answer 2885): the rail's "last used" slot: opening a page in an area that is not on this person's rail
  // keeps it (and the page) in this browser; nothing shows until one is used. Only once the menu (grants) is known.
  const lastKey = userId && perms.data ? lastAreaKey(userId, me.data?.organizationId) : null;
  const pathArea: AreaId = pageLink(nav, pathname)?.area.id ?? AREA_BY_PATH.find(([p]) => pathname.startsWith(p))?.[1] ?? 'home';
  const [lastArea, setLastArea] = useState<LastArea | null>(null);
  useEffect(() => {
    if (!lastKey) return;
    if (!nav.some((a) => a.id === pathArea) && SCREEN_RAIL.some((r) => r.id === pathArea)) {
      const here = { area: pathArea, href: pathname };
      writeLastArea(lastKey, here);
      setLastArea(here);
    } else setLastArea(readLastArea(lastKey, SCREEN_RAIL.map((r) => r.id)));
  }, [lastKey, pathname, pathArea, nav]);

  useEffect(() => {
    // A lapsed session comes back here after sign-in; a deliberate sign-out does not (the next person is someone else).
    if (!isLoading && !accessToken && !signedOut) router.replace(withNextHere('/yx/sign-in'));
  }, [isLoading, accessToken, signedOut, router]);

  if (isLoading || !accessToken) {
    return (
      <div className="yx-auth">
        <Spinner label="Loading" size="md" />
      </div>
    );
  }

  const hit = pageLink(nav, pathname);
  const areaId: AreaId = hit?.area.id ?? AREA_BY_PATH.find(([p]) => pathname.startsWith(p))?.[1] ?? 'home';
  const area: NavArea = nav.find((a) => a.id === areaId) ?? nav[0];
  const first = (a: NavArea) => a.sections[0].items[0];
  const rail = inCompanyOrder(SCREEN_RAIL, moduleOrder).flatMap((r) => {
    const a = nav.find((x) => x.id === r.id);
    return a ? [{ ...r, href: first(a).href }] : [];
  });
  // On a Me page the People rail shows the designed panel "Me"; elsewhere the area's own panel (panelOf).
  const shown = panelOf(area, hit?.link.id);
  const panel = shown.sections.map((s) => ({
    label: s.label,
    items: s.items.map((l) => ({ label: l.label, href: l.href, active: Boolean(hit?.inMenu) && l.id === hit?.link.id, count: l.count ? counts.data?.[l.count] : undefined })),
  }));
  // Breadcrumbs below the top level (founder decision 15 Oct 2026): Area › Page.
  const top = shown.sections[0]?.items[0];
  const crumbs = hit && top && (hit.link.id !== top.id || pathname !== hit.link.href) ? [{ label: shown.title, href: top.href }, { label: hit.link.label }] : undefined;
  const go = (href: string) => router.push(href);

  const mfaMissing = Boolean(mfa.data?.required && mfa.data.factors.length === 0);
  const mfaOverdue = mfaMissing && new Date(mfa.data!.enrolmentDueAt) <= new Date();
  const mfaDue = mfa.data ? new Date(mfa.data.enrolmentDueAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const supportEndsAt = support ? (decodeJwtPayload(accessToken)?.supportEndsAt as string | undefined) : undefined;
  const banner = (
    <>
      {availability.data?.maintenance && <AvailabilityBanner kind="maintenance" live={availability.data.maintenance} />}
      {availability.data?.incident && <AvailabilityBanner kind="degraded" incident={availability.data.incident} />}
      {support && (
        <InlineAlert
          tone="warning"
          title={`Support session in ${actingOrgName ?? 'this company'}${supportEndsAt ? ` until ${new Date(supportEndsAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}`}
          actions={
            <Button size="sm" onClick={() => void switchOutOfOrg().then(() => router.push('/staff/support'))}>
              Leave the company
            </Button>
          }
        >
          Read-only. Pay, identity and bank details are hidden, and the company sees every page you open.
        </InlineAlert>
      )}
      {/* Everywhere except My security itself, where it is set up. */}
      {mfaMissing && pathname !== ME_SECURITY && (mfaOverdue || !mfaHidden) && (
        <NoticeBar
          tone={mfaOverdue ? 'danger' : 'warning'}
          action={
            <Link className="yx-link" href={ME_SECURITY}>
              Set it up
            </Link>
          }
          onDismiss={
            mfaOverdue || !userId
              ? undefined
              : () => {
                  hideForToday(localStore(), 'mfa', userId, todayIst());
                  setMfaHidden(true);
                }
          }
        >
          {mfaOverdue ? 'Admin pages are paused until you add a passkey or an authenticator app.' : `Add a passkey or an authenticator app by ${mfaDue}. After that, admin pages pause.`}
        </NoticeBar>
      )}
      {onPayPage &&
        (payNotices.data ?? [])
          .filter((n) => !hiddenPay.includes(n.id) && !(userId && hiddenToday(localStore(), `pay-${n.id}`, userId, todayIst())))
          .map((n) => (
            <NoticeBar
              key={n.id}
              tone={n.tone}
              onDismiss={
                userId
                  ? () => {
                      hideForToday(localStore(), `pay-${n.id}`, userId, todayIst());
                      setHiddenPay((h) => [...h, n.id]);
                    }
                  : undefined
              }
            >
              <strong>{n.title}.</strong> {n.body}
            </NoticeBar>
          ))}
    </>
  );

  const entityList = entities.data?.filter((e) => !e.archivedAt) ?? [];
  // Only Home reads the month (its counts); every other page shows the company alone, as designed (PLT-01, PPL-01).
  const showPeriod = payPeriods && pathname === '/yx/home';
  const scopePicker =
    entityList.length > 1 || showPeriod ? (
      <ScopePicker
        entities={entityList.length > 1 ? [{ id: 'all', name: `All entities (${entityList.length})`, gstin: '', state: '' }, ...entityList.map((e) => ({ id: e.id, name: e.name, gstin: e.gstin ?? '', state: stateName(e.registeredAddress?.state) }))] : []}
        entity={scope.entity ?? 'all'}
        onEntityChange={(id) => setScope({ ...scope, entity: !id || id === 'all' ? null : id })}
        periods={showPeriod ? recentMonths() : undefined}
        period={scope.period}
        onPeriodChange={(p) => p && setScope({ ...scope, period: p })}
      />
    ) : undefined;
  const meHref = (id: string) => nav.flatMap((a) => a.sections.flatMap((s) => s.items)).find((l) => l.id === id)?.href;
  // The avatar menu holds the personal settings (founder 15 and 26 Oct 2026); the Me side menu is the designed short one.
  const ICON = { delegation: UserCheck, 'notification-prefs': Bell, 'my-assets': Laptop, 'my-bookings': CalendarClock, 'my-language': Languages, me: ShieldCheck } as const;
  // 2950: the avatar menu's own pages in the reader's language too.
  const accountWord = navLabel(locale);
  const account = accountLinks({ support, employee }).map((l) => ({ label: accountWord(l.id, l.label), icon: ICON[l.id as keyof typeof ICON], onSelect: () => go(l.href) }));
  const profileHref = meHref('profile') ?? '/profile';

  // Answer 3347: the store app opens locked (and locks again after the timeout) until the phone's fingerprint or face
  // check passes; the gate sits around every page, so a deep link or a notification tap opens behind it.
  return (
    <AppLockGate setting={appLockSetting} company="YukthiX" onSignOut={() => logout().then((to) => router.push(to))}>
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="Asia/Kolkata">
    <YxI18nProvider locale={locale}>
    <TermsProvider terms={terms}>
    <DesktopFrame
      area={area.id}
      panelTitle={shown.title}
      panel={panel}
      railItems={rail}
      live={{
        onNavigate: go,
        lastUsed: lastArea && !rail.some((r) => r.id === lastArea.area) ? { ...SCREEN_RAIL.find((r) => r.id === lastArea.area)!, href: lastArea.href } : null,
        // T2-H: on a phone, Search opens the designed full-screen phone search.
        onSearch: () => (phone ? go('/yx/search') : setPaletteOpen(true)),
        onHelp: support ? undefined : () => setHelpOpen(true),
        helpUnread: !support && (news?.unread ?? 0) > 0,
        scope: scopePicker,
        accessibility: <AccessibilityMenu value={a11y.prefs} onChange={a11y.setPrefs} />,
        notifications: (
          <NotificationCentre
            items={bell.items}
            loading={bell.loading}
            onMarkAllRead={() => markAll.mutate(undefined, { onSuccess: () => void qc.invalidateQueries({ queryKey: ['yx', 'workspace', 'counts'] }) })}
            onOpenItem={(it) => !it.read && markRead.mutate(it.id)}
            settingsHref="/yx/me/notifications"
            allHref="/yx/notifications"
          />
        ),
        profile: (
          <ProfileMenu
            name={me.data?.name || me.data?.email || 'Your account'}
            email={me.data?.email}
            onProfile={() => go(profileHref)}
            onPreferences={() => go('/profile')}
            links={account}
            onSignOut={() => void logout().then((to) => router.push(to))}
            theme={appearance.theme}
            onThemeChange={appearance.setTheme}
            density={appearance.density}
            onDensityChange={appearance.setDensity}
          />
        ),
        banner,
        breadcrumbs: crumbs,
        panelCollapsed: collapsed,
        onPanelCollapsedChange: setCollapsed,
        // T2-H (answer 2741): the phone tabs open the designed tab landings; on a desk those move on to the menu's page.
        tabs: { home: PHONE_TABS.home, ...(support ? {} : { requests: PHONE_TABS.requests }), ...(employee && !support ? { time: PHONE_TABS.time, pay: PHONE_TABS.pay } : {}), me: support ? profileHref : PHONE_TABS.me },
        tab: phoneTab(pathname),
        tabBadges: { requests: counts.data?.approvals ?? 0 },
        overlays: (
          <>
            <CommandPalette
              groups={palette.groups}
              open={paletteOpen}
              onOpenChange={(o) => {
                setPaletteOpen(o);
                if (!o) palette.reset();
              }}
              onQueryChange={palette.onQueryChange}
              loading={palette.loading}
              placeholder={PALETTE_PLACEHOLDER}
              onSelect={palette.onSelect}
              onClearRecent={palette.onClearRecent}
              onSearchAll={(q) => {
                setPaletteOpen(false);
                go(`/yx/search?q=${encodeURIComponent(q.trim().replace(/^[@#>?]\s*/, ''))}`);
              }}
            />
            {!support && !firstRun.data?.show && (
              // Help H-5 (answer 944): first-run tours float on their page; Help › Tours reads them (useToursPanel). T2-H
              // (2928): they wait until the phone first-run steps are done, so the two never show at once.
              <TourHost pathname={pathname}>
                <DeskHelp open={helpOpen} onOpenChange={setHelpOpen} />
              </TourHost>
            )}
            <ShortcutHelp {...shortcutHelp} groups={shortcutGroups(palette.sequences)} />
          </>
        ),
      }}
    >
      {/* Answer 1050: while YukthiX has the company contained, every page says so. */}
      {contained.data?.contained && <ContainedBanner />}
      <YxPageHelp pathname={pathname} requests={!support && !impersonating}>
        {/* T2-G (6.5): during a planned window, once the API stops answering, the designed maintenance page. */}
        {downForMaintenance(availability.data?.maintenance, availability.isError) ? (
          <AvailabilityState kind="maintenance" feature="YukthiX" until={new Date(availability.data!.maintenance!.endsAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} action={null} />
        ) : (
          <YxNavContext.Provider value={{ nav, ready: perms.isSuccess }}>{pageOff(pathname, modulesOff) ? <ModuleOff module={moduleOfHref(pathname)!} modules={companyModules.data?.modules ?? []} /> : firstRun.data?.show || (storeDevice?.state === 'unlinked' && !linkLater()) ? <PhoneFirstRun link={storeDevice} /> : firstRun.isLoading ? <Spinner label="Loading" size="md" /> : children}</YxNavContext.Provider>
        )}
      </YxPageHelp>
    </DesktopFrame>
    </TermsProvider>
    </YxI18nProvider>
    </NextIntlClientProvider>
    </AppLockGate>
  );
}

/** The menu in the company's own words (T2-G 84a) and, for a Hindi reader, its self-service links in Hindi (84b). */
function termedNav(terms: Terms | undefined, locale: YxLocale, nav: NavArea[]): NavArea[] {
  if (!terms && locale === 'en') return nav;
  const word = (s: string) => (terms ? applyTerms(s, terms) : s);
  const label = navLabel(locale);
  return nav.map((a) => ({ ...a, sections: a.sections.map((s) => ({ ...s, ...(s.label ? { label: word(s.label) } : {}), items: s.items.map((l) => ({ ...l, label: word(label(l.id, l.label)) })) })) }));
}
