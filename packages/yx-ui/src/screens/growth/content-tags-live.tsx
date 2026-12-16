import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '../../components/button';
import { Tag } from '../../components/display';
import { EmptyState, ErrorState, InlineAlert, Skeleton } from '../../components/feedback';
import { FormField } from '../../components/field';
import { TextField } from '../../components/inputs';
import { useToast } from '../../components/notify';
import { Select } from '../../components/select';
import { PageHeader } from '../../components/shell';
import { DataTable } from '../../components/table';
import { GrowthFrame } from './growth-kit';
import type { LoadState } from './perf-goals';

/** Answer 3310 (8): one company list of tags shared by help articles, courses, policies and company documents. */
export type TagKind = 'article' | 'course' | 'policy' | 'document';
export interface TaggedItem {
  kind: TagKind;
  id: string;
  title: string;
  href: string;
}
export interface CompanyTag {
  id: string;
  name: string;
  items: number;
}
export interface LiveTags {
  /** The item's tags, the company's names to pick from, and saving the item's tags (absent: read only). */
  value: string[];
  suggestions: string[];
  onSave?: (names: string[]) => Promise<unknown>;
}

export const TAGS_PER_ITEM = 10;
const KIND_WORD: Record<TagKind, string> = { article: 'Help article', course: 'Course', policy: 'Policy', document: 'Company document' };

/** The tags of one item: chips; writers add (a known name or a new one) and remove, then save. */
export function TagsEditor({ tags, label = 'Tags' }: { tags: LiveTags; label?: string }) {
  const { toast } = useToast();
  const [names, setNames] = useState(tags.value);
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const has = (n: string) => names.some((m) => m.toLowerCase() === n.toLowerCase());
  const add = (raw: string) => {
    const n = raw.replace(/\s+/g, ' ').trim();
    if (!n) return setProblem('Type a tag first.');
    if (n.length > 40) return setProblem('A tag is at most 40 characters.');
    if (has(n)) return setProblem('That tag is already on it.');
    if (names.length >= TAGS_PER_ITEM) return setProblem(`Up to ${TAGS_PER_ITEM} tags on one item.`);
    setProblem(null);
    setNames([...names, tags.suggestions.find((s) => s.toLowerCase() === n.toLowerCase()) ?? n]);
    setTyped('');
  };
  if (!tags.onSave)
    return (
      <div className="yx-ops-row" aria-label={label} role="group">
        {tags.value.length ? tags.value.map((n) => <Tag key={n}>{n}</Tag>) : <span className="yx-ops-muted">No tags</span>}
      </div>
    );
  const changed = names.join('\n') !== tags.value.join('\n');
  const save = async () => {
    if (!changed) return toast({ tone: 'default', title: 'Nothing has changed yet.' });
    setBusy(true);
    try {
      await tags.onSave!(names);
      toast({ tone: 'success', title: 'Tags saved.' });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'The tags were not saved. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const offer = tags.suggestions.filter((s) => !has(s)).slice(0, 6);
  return (
    <div className="yx-ops-stack" data-gap="sm">
      <FormField label={label} optional helper="Shared with help articles, courses, policies and company documents, so people find all of them under one tag." error={problem}>
        <span className="yx-ops-row">
          <TextField value={typed} onChange={(v) => (setTyped(v), setProblem(null))} maxLength={40} placeholder="Add a tag" onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add(typed))} />
          <Button size="sm" icon={Plus} onClick={() => add(typed)}>
            Add
          </Button>
        </span>
      </FormField>
      {names.length > 0 && (
        <div className="yx-ops-row" role="group" aria-label={`${label} on this item`}>
          {names.map((n) => (
            <Tag key={n} onRemove={() => setNames(names.filter((m) => m !== n))}>
              {n}
            </Tag>
          ))}
        </div>
      )}
      {offer.length > 0 && (
        <div className="yx-ops-row" role="group" aria-label="Tags in use">
          <span className="yx-ops-muted">In use:</span>
          {offer.map((s) => (
            <Button key={s} size="sm" onClick={() => add(s)}>
              {s}
            </Button>
          ))}
        </div>
      )}
      <span className="yx-ops-row">
        <Button size="sm" loading={busy} onClick={() => void save()}>
          Save tags
        </Button>
      </span>
    </div>
  );
}

export interface LiveTagsPage {
  state: LoadState;
  onRetry?: () => void;
  tags: CompanyTag[];
  tagId: string | null;
  onTag: (id: string | null) => void;
  items: TaggedItem[] | null;
  itemsState?: LoadState;
  onOpen: (item: TaggedItem) => void;
}

/** Learning › Tags: pick a tag, see the help articles, courses, policies and documents under it that you may open. */
export function TagsScreen({ live }: { live: LiveTagsPage }) {
  const tag = live.tags.find((t) => t.id === live.tagId) ?? null;
  const body =
    live.state === 'error' ? (
      <ErrorState title="We couldn't load the tags." description="Try again in a moment." onRetry={live.onRetry} />
    ) : live.state !== 'ready' ? (
      <Skeleton height={300} />
    ) : live.tags.length === 0 ? (
      <EmptyState title="No tags yet" description="The people who write help articles, courses, policies and company documents add tags to them." />
    ) : (
      <div className="yx-ops-stack">
        <FormField label="Tag">
          <Select value={live.tagId} onChange={(v) => live.onTag(v)} searchable options={live.tags.map((t) => ({ value: t.id, label: t.name }))} placeholder="Choose a tag" />
        </FormField>
        {!tag ? (
          <InlineAlert tone="info">Choose a tag to see what is under it.</InlineAlert>
        ) : live.itemsState === 'error' ? (
          <ErrorState title="We couldn't load this tag." description="Try again in a moment." onRetry={() => live.onTag(tag.id)} />
        ) : !live.items ? (
          <Skeleton height={200} />
        ) : (
          <DataTable
            label={`Tagged ${tag.name}`}
            rows={live.items}
            getRowId={(r) => `${r.kind}:${r.id}`}
            onRowClick={(r) => live.onOpen(r)}
            rowNoun={['item', 'items']}
            empty={<EmptyState title="Nothing you can open" description="Items under this tag that are not open to you are not listed." />}
            columns={[
              { key: 'title', header: 'Item', value: (r) => r.title, width: 460 },
              { key: 'kind', header: 'Type', value: (r) => KIND_WORD[r.kind], width: 180 },
            ]}
          />
        )}
      </div>
    );
  return (
    <GrowthFrame area="learning" active="Tags" persona="emp">
      <PageHeader title="Tags" description="One list of tags for help articles, courses, policies and company documents. You see only what you may open." />
      {body}
    </GrowthFrame>
  );
}
