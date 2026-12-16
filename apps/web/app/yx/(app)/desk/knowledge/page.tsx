'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Spinner } from '@yukthix/ui';
import { KbEditorScreen, type BinItem, type DeskSummary, type KbArticle, type KbArticleRow, type KbBlock, type KbFilters, type KbGaps, type KbSpace, type KbTemplate } from '@yukthix/ui/desk';
import { apiFetch } from '../../../../../lib/api-client';
import { useAuth } from '../../../../../lib/auth-context';
import { useYxPermissions } from '../../../../../lib/yx-org';
import { deskState, useDesk, useDeskDownload, useDeskWrite } from '../../../../../lib/yx-desk';
import { useItemTags, useOutsideShare } from '../../../../../lib/yx-learning';

const id = encodeURIComponent;

// Helpdesk › Knowledge base: the designed HLP-04 knowledge base editor with `live` (Helpdesk design wiring, round 4).
// Spaces, articles with four-eyes review, blocks, templates, content gaps and the recycle bin. ?article=<id> opens an
// article (notices link there). The API checks every rule.
function Knowledge() {
  const router = useRouter();
  const params = useSearchParams();
  const articleId = params.get('article');
  const { accessToken } = useAuth();
  const token = accessToken ?? undefined;
  const perms = useYxPermissions();
  const writer = perms.has('desk.kb.author') || perms.has('desk.kb.publish');
  const spaces = useDesk<KbSpace[]>('/kb/spaces');
  const [spaceId, setSpaceId] = useState<string | null>(null);
  const [filters, setFilters] = useState<KbFilters>({ search: '', state: 'all', outdated: false });
  const [q, setQ] = useState('');
  useEffect(() => {
    const h = setTimeout(() => setQ(filters.search.trim()), 250);
    return () => clearTimeout(h);
  }, [filters.search]);
  const article = useDesk<KbArticle>(articleId ? `/kb/articles/${id(articleId)}` : null);
  // Answer 3310 (8): the open article's shared tags (authors edit them).
  const articleTags = useItemTags('article', articleId, perms.has('desk.kb.author'));
  // Answer 3310 (1): outside links, only for an article published for employees or the public.
  const shareable = article.data?.state === 'published' && article.data.audience !== 'agents';
  const outsideShare = useOutsideShare('article', shareable ? articleId : null, perms.has('desk.kb.author'));
  useEffect(() => {
    if (article.data && article.data.spaceId !== spaceId) setSpaceId(article.data.spaceId);
    else if (!spaceId && !articleId && spaces.data?.length) setSpaceId(spaces.data[0].id);
  }, [article.data, spaces.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const query = new URLSearchParams({ ...(spaceId ? { spaceId } : {}), ...(filters.state !== 'all' ? { state: filters.state } : {}), ...(filters.outdated ? { outdated: 'true' } : {}), ...(q ? { search: q } : {}) });
  const articles = useDesk<KbArticleRow[]>(spaceId ? `/kb/articles?${query}` : null, { keepPrevious: true });
  const blocks = useDesk<KbBlock[]>(writer ? '/kb/blocks' : null);
  const templates = useDesk<KbTemplate[]>(writer ? '/kb/templates' : null);
  const bin = useDesk<BinItem[]>(perms.has('desk.kb.publish') || perms.has('desk.desk.create') || perms.has('desk.settings.manage') || perms.has('desk.ticket.view') ? '/recycle-bin' : null);
  const desks = useDesk<DeskSummary[]>('/desks');
  const write = useDeskWrite();
  const downloadFile = useDeskDownload();
  // Answer 3310 (5): the space's activity (counts only).
  const activity = useDesk<{ days: number; views: number; searches: number; solved: number; helpful: number; notHelpful: number }>(spaceId ? `/kb/spaces/${id(spaceId)}/activity` : null);
  // Answers 1642, 1681: the company's search words, for its Service Desk owner.
  // Answer 3310 (7): authors need to know whether AI summaries are on (the same call, shared by the query cache).
  const words = useDesk<{ synonyms: string; synonymsDefault: string; reviewMonths: number; pageHelp?: boolean; publicApproval?: boolean; aiSummary?: boolean; outsideShare?: boolean; outsideShareMaxDays?: number }>(perms.has('desk.desk.create') ? '/kb/settings' : null);
  const open = (a: string | null) => router.replace(a ? `/yx/desk/knowledge?article=${id(a)}` : '/yx/desk/knowledge');
  // A search answers from every state, so the state and out-of-date filters are applied here too.
  const rows = (articles.data ?? []).filter((r) => (filters.state === 'all' || r.state === filters.state) && (!filters.outdated || r.outdated));
  return (
    <KbEditorScreen
      live={{
        state: deskState(spaces),
        onRetry: () => void spaces.refetch(),
        spaces: spaces.data ?? [],
        spaceId,
        onSelectSpace: (s) => {
          setSpaceId(s);
          if (articleId) open(null);
        },
        canCreateSpace: perms.has('desk.desk.create') || perms.has('desk.settings.manage'),
        desks: desks.data ?? [],
        articles: rows,
        articlesState: articles.isError ? 'error' : articles.data || !spaceId ? 'ready' : 'loading',
        filters,
        onFilters: setFilters,
        articleId,
        articleTags,
        outsideShare,
        article: article.data ?? null,
        articleState: deskState(article),
        onOpenArticle: open,
        blocks: writer ? (blocks.data ?? []) : null,
        templates: writer ? (templates.data ?? []) : null,
        canSeeGaps: perms.has('desk.report.view') || perms.has('desk.kb.publish'),
        searchWords: words.data ? { value: words.data.synonyms, starter: words.data.synonymsDefault, onSave: (synonyms) => write('/kb/settings', 'PUT', { synonyms }) } : null,
        // Answer 1841: the check-again interval and page help moved here from desk Settings.
        reviewMonths: words.data ? { value: words.data.reviewMonths, onSave: (reviewMonths) => write('/kb/settings', 'PUT', { reviewMonths }) } : null,
        pageHelp: words.data && words.data.pageHelp != null ? { value: words.data.pageHelp, onChange: (pageHelp) => write('/kb/settings', 'PUT', { pageHelp }) } : null,
        // Answer 3310 (2): a second space manager approves a space going public.
        publicApproval: words.data && words.data.publicApproval != null ? { value: words.data.publicApproval, onChange: (publicApproval) => write('/kb/settings', 'PUT', { publicApproval }) } : null,
        aiSummary: words.data && words.data.aiSummary != null ? { value: words.data.aiSummary, onChange: (aiSummary) => write('/kb/settings', 'PUT', { aiSummary }) } : null,
        outsideShareRule: words.data && words.data.outsideShare != null ? { on: words.data.outsideShare, maxDays: words.data.outsideShareMaxDays ?? 30, onChange: (v) => write('/kb/settings', 'PUT', v) } : null,
        // Answer 3310 (7): offered to authors only when the company has it on.
        ...(perms.has('desk.kb.author') && article.data?.aiSummaryOffered ? { onAiSummary: async (articleId: string, input: { title: string; bodyHtml: string }) => (await write<{ summary: string }>(`/kb/articles/${id(articleId)}/ai-summary`, 'POST', input)).summary } : {}),
        onPublicDecision: (s, approve) => write(`/kb/spaces/${id(s)}/public`, 'POST', { approve }),
        canMakeTask: perms.has('desk.task.work'),
        // Answer 3310 (6): the article list as CSV (audited on the server).
        activity: activity.data ?? null,
        onExport: () => downloadFile(`/kb/articles/export?${query}`, 'knowledge-articles.csv'),
        onLoadGaps: (from, to) => apiFetch(`/desk/kb/gaps?from=${id(from)}&to=${id(to)}`, {}, token) as Promise<KbGaps>,
        onGapTask: async (deskId, text) => {
          await write('/kb/gaps/task', 'POST', { deskId, query: text.slice(0, 150) });
        },
        bin: bin.data ?? null,
        onRestore: async (b) => {
          await write(`/recycle-bin/${id(b)}/restore`, 'POST');
        },
        onSaveSpace: async (s, input) => {
          const r = await write<{ id: string }>(s ? `/kb/spaces/${id(s)}` : '/kb/spaces', s ? 'PATCH' : 'POST', input);
          setSpaceId(r.id);
        },
        onSaveCategory: async (s, c, input) => {
          await write(c ? `/kb/spaces/${id(s)}/categories/${id(c)}` : `/kb/spaces/${id(s)}/categories`, c ? 'PATCH' : 'POST', input);
        },
        onDeleteCategory: async (s, c) => {
          await write(`/kb/spaces/${id(s)}/categories/${id(c)}`, 'DELETE');
        },
        onReorderCategories: async (s, ids) => {
          await write(`/kb/spaces/${id(s)}/categories/order`, 'PUT', { ids });
        },
        onCreateArticle: (input) => write<{ id: string }>('/kb/articles', 'POST', input),
        onSaveDraft: (a, input) => write<{ version: number }>(`/kb/articles/${id(a)}/versions`, 'POST', input),
        onSubmit: async (a, version) => {
          await write(`/kb/articles/${id(a)}/submit`, 'POST', { version });
        },
        onReview: async (a, input) => {
          await write(`/kb/articles/${id(a)}/review`, 'POST', input);
        },
        onUpdateMeta: async (a, version, change) => {
          await write(`/kb/articles/${id(a)}`, 'PATCH', { version, ...change });
        },
        onMarkReviewed: (a, version) => write<{ reviewDueOn: string }>(`/kb/articles/${id(a)}/reviewed`, 'POST', { version }),
        onRetire: async (a) => {
          await write(`/kb/articles/${id(a)}/retire`, 'POST');
        },
        onRepublish: async (a) => {
          await write(`/kb/articles/${id(a)}/republish`, 'POST');
        },
        onDelete: async (a) => {
          await write(`/kb/articles/${id(a)}`, 'DELETE');
        },
        onFollow: async (a, follow) => {
          await write(`/kb/articles/${id(a)}/follow`, 'POST', { follow });
        },
        onFlag: async (a, reason) => {
          await write(`/kb/articles/${id(a)}/flag`, 'POST', { reason });
        },
        onSaveBlock: async (b, input) => {
          await write(b ? `/kb/blocks/${id(b)}` : '/kb/blocks', b ? 'PATCH' : 'POST', input);
        },
        onSaveTemplate: async (t, input) => {
          await write(t ? `/kb/templates/${id(t)}` : '/kb/templates', t ? 'PATCH' : 'POST', input);
        },
        onSearchUsers: perms.has('desk.member.manage') ? (s) => apiFetch(`/desk/users?search=${id(s)}`, {}, token) : undefined,
      }}
    />
  );
}

export default function YxDeskKnowledgePage() {
  return (
    <Suspense fallback={<Spinner label="Loading" size="md" />}>
      <Knowledge />
    </Suspense>
  );
}
