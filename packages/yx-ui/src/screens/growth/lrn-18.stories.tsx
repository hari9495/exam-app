import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Card } from '../../components/shell';
import { TagsEditor, TagsScreen, type LiveTagsPage, type TaggedItem } from './content-tags-live';

const meta: Meta = { title: 'Screens/Learning/LRN-18 · Tags', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;

const TAGS = [
  { id: 't1', name: 'Fire safety', items: 4 },
  { id: 't2', name: 'Induction', items: 7 },
  { id: 't3', name: 'Travel', items: 3 },
];
const ITEMS: TaggedItem[] = [
  { kind: 'course', id: 'c1', title: 'Fire safety basics', href: '/yx/learning/catalogue?q=Fire%20safety%20basics' },
  { kind: 'article', id: 'a1', title: 'KB-31 · Where the fire exits are', href: '/yx/desk/help?article=31' },
  { kind: 'policy', id: 'p1', title: 'POL-009 · Fire and evacuation', href: '/yx/desk/policies?policy=p1' },
  { kind: 'document', id: 'd1', title: 'Evacuation map, Chennai office', href: '/yx/people/company-documents?folder=f1' },
];
function Page({ start = 't1', over = {} }: { start?: string | null; over?: Partial<LiveTagsPage> }) {
  const [tagId, setTagId] = useState<string | null>(start);
  return <TagsScreen live={{ state: 'ready', tags: TAGS, tagId, onTag: setTagId, items: tagId ? ITEMS : null, onOpen: () => undefined, ...over }} />;
}

export const Live: S = { name: 'Live · items under a tag', render: () => <Page /> };
export const Choose: S = { name: 'Live · choose a tag', render: () => <Page start={null} /> };
export const NoTags: S = { name: 'Live · no tags yet', render: () => <Page over={{ tags: [] }} /> };
export const Failed: S = { name: 'Live · could not load', render: () => <Page over={{ state: 'error' }} /> };
export const Editor: S = {
  name: 'Tags editor · on an item',
  render: () => (
    <div style={{ padding: 24, maxWidth: 560 }}>
      <Card title="Tags">
        <TagsEditor tags={{ value: ['Fire safety'], suggestions: TAGS.map((t) => t.name), onSave: async () => undefined }} />
      </Card>
    </div>
  ),
};
