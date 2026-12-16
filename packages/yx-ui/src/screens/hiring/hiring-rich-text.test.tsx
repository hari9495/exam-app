import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Editor } from '@tiptap/react';
import { ToastProvider } from '../../components/notify';
import { ApplicationDrawer } from './candidate-application';
import { sampleApplication } from './hir-05-candidate.stories';
import { CreateJobSheet } from './hiring-plan';
import { CareersJobScreen } from '../portals/t9-candidate';
import { JOB_DETAIL } from '../portals/t9-cand-data';
import { ScorecardScreen, type LiveScorecard } from './hiring-pipeline';
import { sampleInterview, sampleLive } from './hir-07-scorecard.stories';
import type { InterviewView } from './live/types';

// Answer 3331, hiring: candidate notes, scorecard summaries and job descriptions are rich text. Positive and negative.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const wrap = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const editorOf = async (name: string | RegExp) => (screen.getAllByRole('textbox', { name }).at(-1) as unknown as { editor: Editor }).editor;
const PEOPLE = [{ id: '0b6f5c1e-2d3a-4b5c-8d9e-0f1a2b3c4d5e', name: 'Divya Rao', email: 'divya@demo.test' }];

describe('Candidate note (rich)', () => {
  async function openNote(props: Partial<React.ComponentProps<typeof ApplicationDrawer>> = {}) {
    const onNote = vi.fn(async () => undefined);
    wrap(<ApplicationDrawer {...sampleApplication} onNote={onNote} {...props} />);
    await ue.click(screen.getByRole('tab', { name: /Notes/ }));
    await ue.click(screen.getByRole('button', { name: 'Add a note' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a note' });
    return { onNote, dialog };
  }

  it('saves the formatted note as HTML, with @mention offered from the teammates given', async () => {
    const upload = vi.fn();
    const { onNote, dialog } = await openNote({ text: { people: PEOPLE, upload, fileUrl: (p) => p } });
    expect(within(dialog).getByRole('button', { name: 'Mention someone' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Add picture' })).toBeInTheDocument();
    const editor = await editorOf(/^Note/);
    act(() => {
      editor.commands.setContent('<p><strong>Strong</strong> on HACCP</p>', { emitUpdate: true });
    });
    await ue.click(within(dialog).getByRole('button', { name: 'Save note' }));
    await waitFor(() => expect(onNote).toHaveBeenCalledWith('<p><strong>Strong</strong> on HACCP</p>', null));
  });

  it('refuses an empty note without a rating; without teammates or upload there is no @mention or picture', async () => {
    const { onNote, dialog } = await openNote();
    expect(within(dialog).queryByRole('button', { name: 'Mention someone' })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Add picture' })).toBeNull();
    const editor = await editorOf(/^Note/);
    act(() => {
      editor.commands.setContent('<p> </p>', { emitUpdate: true });
    });
    await ue.click(within(dialog).getByRole('button', { name: 'Save note' }));
    expect(await within(dialog).findByText('Enter a note or choose a rating.')).toBeInTheDocument();
    expect(onNote).not.toHaveBeenCalled();
  });

  it('shows saved notes formatted, and old plain notes as text', async () => {
    const app = { ...sampleApplication.app!, notes: [{ id: 'n2', author: 'Divya', note: '<p><strong>Hire</strong></p>', rating: null, at: new Date().toISOString() }, ...sampleApplication.app!.notes] };
    const { container } = wrap(<ApplicationDrawer {...sampleApplication} app={app} />);
    await ue.click(screen.getByRole('tab', { name: /Notes/ }));
    await waitFor(() => expect(container.ownerDocument.querySelector('[aria-label="Note by Divya"] strong')).toHaveTextContent('Hire'));
    expect(screen.getByText('Good energy on the phone.')).toBeInTheDocument();
  });
});

describe('Scorecard summary (rich)', () => {
  const card = { id: 'sc2', panelistUserId: 'u2', panelistName: 'Kavya Rao', mine: true, recommendation: null, weightedScore: null, passes: null, submittedAt: null, ratings: [{ itemId: 'a', rating: 4, notes: 'Good' }] };
  const view = (over: Partial<InterviewView['scorecards'][number]>): InterviewView => ({ ...sampleInterview, viewer: { isPanelist: true, isOverseer: false }, scorecards: [{ ...card, status: 'draft', summary: null, ...over }], result: null });
  const live = (v: InterviewView, over: Partial<LiveScorecard> = {}): LiveScorecard => ({ ...sampleLive, onSave: vi.fn(async () => ({})), onSubmit: vi.fn(async () => ({})), onResendInterview: vi.fn(async () => ({})), onCancelInterview: vi.fn(async () => ({})), view: v, canManage: false, ...over });

  it('saves the formatted summary as HTML; pictures can be added, @mentions cannot (a draft is private)', async () => {
    const l = live(view({}), { text: { upload: vi.fn(), fileUrl: (p) => p, people: PEOPLE } });
    wrap(<ScorecardScreen live={l} />);
    expect(screen.getByRole('button', { name: 'Add picture' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mention someone' })).toBeNull();
    const editor = await editorOf(/^Summary/);
    act(() => {
      editor.commands.setContent('<p>Hire: <em>clear</em> on HACCP</p>', { emitUpdate: true });
    });
    await ue.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(l.onSave).toHaveBeenCalledWith(expect.objectContaining({ summary: '<p>Hire: <em>clear</em> on HACCP</p>' })));
  });

  it('an emptied summary is sent as none; a submitted one is read-only', async () => {
    const l = live(view({ summary: '<p>old</p>' }));
    const { unmount } = wrap(<ScorecardScreen live={l} />);
    const editor = await editorOf(/^Summary/);
    act(() => {
      editor.commands.setContent('<p></p>', { emitUpdate: true });
    });
    await ue.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(l.onSave).toHaveBeenCalledWith(expect.objectContaining({ summary: null })));
    unmount();
    wrap(<ScorecardScreen live={live(view({ status: 'submitted', recommendation: 'yes', summary: '<p><strong>Hire</strong></p>', weightedScore: 4, passes: true, submittedAt: '2026-09-29T06:30:00Z' }))} />);
    const done = (await editorOf(/^Summary/));
    expect(done.isEditable).toBe(false);
    expect(screen.queryByRole('button', { name: 'Save draft' })).toBeNull();
  });
});

describe('Job description (rich, public)', () => {
  it('is an editor without @mention, pictures or files; a drafted description arrives as paragraphs and is sent as HTML', async () => {
    const onCreate = vi.fn(async () => undefined);
    wrap(<CreateJobSheet open onOpenChange={() => undefined} onCreate={onCreate} onDraftDescription={async () => 'About the role\nWhat you will do'} />);
    expect(screen.queryByRole('button', { name: 'Mention someone' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add picture' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Attach file' })).toBeNull();
    await ue.type(screen.getByLabelText(/Job title/), 'QA Chemist');
    await ue.click(screen.getByRole('button', { name: 'Draft the description' }));
    await ue.click(screen.getByRole('button', { name: 'Create job' }));
    await waitFor(() => expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ title: 'QA Chemist', description: '<p>About the role<br>What you will do</p>' })));
  });

  it('sends no description when the box is left empty', async () => {
    const onCreate = vi.fn(async () => undefined);
    wrap(<CreateJobSheet open onOpenChange={() => undefined} onCreate={onCreate} />);
    await ue.type(screen.getByLabelText(/Job title/), 'QA Chemist');
    await ue.click(screen.getByRole('button', { name: 'Create job' }));
    await waitFor(() => expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ description: undefined })));
  });

  it('the careers page shows the formatted description, and plain text where there is none', async () => {
    const { container, unmount } = wrap(<CareersJobScreen tenant="Kaveri Foods" detail={{ ...JOB_DETAIL, aboutHtml: '<h3>What you will do</h3><ul><li><p>Test batches</p></li></ul><p>Prepare <b>meals</b> daily.</p>' }} today={new Date(2026, 10, 9)} />);
    await waitFor(() => expect(container.querySelector('[aria-label="The job"] h3')).toHaveTextContent('What you will do'));
    expect(container.querySelector('[aria-label="The job"] li')).toHaveTextContent('Test batches');
    expect(container.querySelector('[aria-label="The job"]')!.innerHTML.match(/<([a-z]+)[^>]*>meals/)?.[0]).toBe('<strong>meals'); // bold kept (the editor writes <b> as <strong>)
    unmount();
    wrap(<CareersJobScreen tenant="Kaveri Foods" detail={JOB_DETAIL} today={new Date(2026, 10, 9)} />);
    expect(screen.getByText(JOB_DETAIL.about)).toBeInTheDocument();
  });
});
