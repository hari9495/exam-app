import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { createTranslator } from 'use-intl';
import { EN, HI } from './messages';
import { formatDate, formatDateIndia } from '../lib/format';

// T2-G 84b (answer 2743): Hindi for the self-service screens, on next-intl's core (use-intl): the web sets the reader's
// language once (YxI18nProvider beside next-intl's NextIntlClientProvider); a kit screen reads its words with useYxT.
// English is the default (no provider: stories, tests, admin pages) and the fallback for any word not yet in Hindi.

export type YxLocale = 'en' | 'hi';
export type YxNamespace = keyof typeof EN;

type Tree = { [k: string]: string | Tree };
/** English with the Hindi words laid over it: every key exists, missing Hindi words stay English. */
export function overlay(base: Tree, over: Tree | undefined): Tree {
  if (!over) return base;
  return Object.fromEntries(Object.entries(base).map(([k, v]) => [k, typeof v === 'string' ? (typeof over[k] === 'string' ? over[k] : v) : overlay(v, over[k] as Tree | undefined)]));
}

export const KIT_MESSAGES: Record<YxLocale, Tree> = { en: EN as unknown as Tree, hi: overlay(EN as unknown as Tree, HI as Tree) };

const LocaleContext = createContext<YxLocale>('en');

export function YxI18nProvider({ locale, children }: { locale: YxLocale; children: ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export const useYxLocale = () => useContext(LocaleContext);

/** The screen's words in the reader's language: t('title'), t('helper', { company: 'English' }). */
export function useYxT<N extends YxNamespace>(namespace: N) {
  const locale = useYxLocale();
  return useMemo(() => {
    const t = createTranslator({ locale, messages: KIT_MESSAGES[locale], namespace: namespace as string, timeZone: 'Asia/Kolkata', onError: () => undefined, getMessageFallback: ({ key }) => key });
    return (key: keyof (typeof EN)[N] & string, values?: Record<string, string | number>) => (t as unknown as (k: string, v?: Record<string, string | number>) => string)(key, values);
  }, [locale, namespace]);
}

/** A date in Indian style in the reader's language: "3 Dec 2026" or "3 दिस॰ 2026". */
/** An instant's India date in the reader's language (requests: the same day on the desk and the phone, wherever the viewer is). */
export function formatIndiaDateIn(locale: YxLocale, d: Date): string {
  return locale === 'hi' ? new Intl.DateTimeFormat('hi-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(d) : formatDateIndia(d);
}

export function formatDateIn(locale: YxLocale, d: Date): string {
  // English is the kit's own date words (formatDate); Hindi the browser's Hindi month names, the same local day.
  return locale === 'hi' ? new Intl.DateTimeFormat('hi-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(d) : formatDate(d);
}

/** A number in Indian grouping (12,34,567) in the reader's language. */
export function formatNumberIn(locale: YxLocale, n: number): string {
  return new Intl.NumberFormat(locale === 'hi' ? 'hi-IN' : 'en-IN').format(n);
}

/** 2914: the request status words the server sends, in the reader's language; a status not known here stays as sent. */
const REQ_STATUS_KEY: Record<string, string> = { Pending: 'pending', Approved: 'approved', Rejected: 'rejected', 'Sent back': 'sentBack', Withdrawn: 'withdrawn', Draft: 'draft', Waiting: 'waiting' };
export function useRequestStatus() {
  const t = useYxT('reqStatus');
  return (status: string) => (REQ_STATUS_KEY[status] ? t(REQ_STATUS_KEY[status] as never) : status);
}

/** 2951: where a request is, as parts the web passes (status, date, step); the kit words them in the reader's language. */
export interface RequestWhere {
  state: 'pending' | 'approved' | 'rejected' | 'withdrawn' | 'sent_back';
  /** Decided on (approved, rejected), or sent on (pending). */
  on?: Date;
  /** The step a pending request is at. */
  step?: { name: string; index: number; of: number };
  /** Who has it now (pending). */
  waitingOn?: string;
}

/** `line`: the desk's "where it is" ("Approved on 3 Dec 2026"); `short`: the phone's line ("With Divya since 1 Dec 2026"). */
export function useRequestWhere() {
  const t = useYxT('requestWhere');
  const locale = useYxLocale();
  const day = (d: Date) => formatIndiaDateIn(locale, d);
  const line = (w: RequestWhere): string =>
    w.state === 'pending' ? (w.step ? t('step', { step: w.step.name, index: w.step.index, of: w.step.of }) : t('waiting'))
    : w.state === 'approved' ? (w.on ? t('approvedOn', { date: day(w.on) }) : t('approved'))
    : w.state === 'rejected' ? (w.on ? t('rejectedOn', { date: day(w.on) }) : t('rejected'))
    : w.state === 'sent_back' ? t('sentBack') : t('withdrawn');
  const short = (w: RequestWhere): string =>
    w.state === 'pending' ? (w.waitingOn ? (w.on ? t('withSince', { who: w.waitingOn, date: day(w.on) }) : t('with', { who: w.waitingOn })) : w.on ? t('sent', { date: day(w.on) }) : t('waiting'))
    : w.state === 'approved' || w.state === 'rejected' ? (w.on ? t('decidedOn', { status: t(w.state), date: day(w.on) }) : t(w.state)) : line(w);
  return { line, short, with: (who: string) => t('with', { who }) };
}
