import { useState } from 'react';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { Button } from '../../components/button';
import { EmptyState, ErrorState, Skeleton } from '../../components/feedback';
import { useToast } from '../../components/notify';
import { PageHeader } from '../../components/shell';
import { DataTable } from '../../components/table';
import { formatDate } from '../../lib/format';
import { GrowthFrame } from './growth-kit';
import type { LoadState } from './perf-goals';

/** Answer 3310 (4): what a person keeps to read again later. */
export type SavedKind = 'article' | 'policy' | 'course';
export interface SavedItem {
  kind: SavedKind;
  id: string;
  title: string;
  href: string;
  savedAt: string;
}
export interface LiveSaved {
  state: LoadState;
  onRetry?: () => void;
  items: SavedItem[];
  onOpen: (item: SavedItem) => void;
  onUnsave: (item: SavedItem) => Promise<unknown>;
}

const KIND_WORD: Record<SavedKind, string> = { article: 'Help article', policy: 'Policy', course: 'Course' };

/** The Save toggle used on a help article, a policy and a course card. Pressed shows "Saved". */
export function SaveToggle({ saved, onChange, size = 'sm' }: { saved: boolean; onChange: (saved: boolean) => Promise<unknown>; size?: 'sm' | 'md' }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const flip = async () => {
    setBusy(true);
    try {
      await onChange(!saved);
      toast({ tone: 'success', title: saved ? 'Removed from Saved.' : 'Saved. Find it under Learning › Saved.' });
    } catch {
      toast({ tone: 'error', title: saved ? 'Couldn’t remove it. Try again.' : 'Couldn’t save it. Try again.' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button size={size} icon={saved ? BookmarkCheck : Bookmark} aria-pressed={saved} loading={busy} onClick={() => void flip()}>
      {saved ? 'Saved' : 'Save'}
    </Button>
  );
}

/** Learning › Saved: help articles, policies and courses I saved, newest first. */
export function SavedScreen({ live }: { live: LiveSaved }) {
  const { toast } = useToast();
  const body =
    live.state === 'error' ? (
      <ErrorState title="We couldn't load your saved items." description="Try again in a moment." onRetry={live.onRetry} />
    ) : live.state !== 'ready' ? (
      <Skeleton height={300} />
    ) : (
      <DataTable
        label="Saved"
        rows={live.items}
        getRowId={(r) => `${r.kind}:${r.id}`}
        onRowClick={(r) => live.onOpen(r)}
        rowNoun={['item', 'items']}
        empty={<EmptyState title="Nothing saved yet" description="Use Save on a help article, a policy or a course to keep it here." />}
        columns={[
          { key: 'title', header: 'Item', value: (r) => r.title, width: 420 },
          { key: 'kind', header: 'Type', value: (r) => KIND_WORD[r.kind], width: 150 },
          { key: 'savedAt', header: 'Saved on', value: (r) => formatDate(new Date(r.savedAt)), width: 140 },
        ]}
        rowButtons={(r) => (
          <Button size="sm" onClick={() => void live.onUnsave(r).then(() => toast({ tone: 'success', title: 'Removed from Saved.' }), () => toast({ tone: 'error', title: 'Couldn’t remove it. Try again.' }))}>
            Remove
          </Button>
        )}
      />
    );
  return (
    <GrowthFrame area="learning" active="Saved" persona="emp">
      <PageHeader title="Saved" description="Help articles, policies and courses you saved to read again. Items you can no longer open drop out." facts={live.state === 'ready' ? `${live.items.length} saved` : undefined} />
      {body}
    </GrowthFrame>
  );
}
