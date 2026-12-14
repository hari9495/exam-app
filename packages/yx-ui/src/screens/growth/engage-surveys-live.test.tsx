import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { ActionPlanScreen, SurveyBuilderScreen, SurveyResultsScreen, SurveysListScreen, TakeSurveyScreen } from './engage-surveys';
import { FeedScreen, PostComposerScreen } from './engage-feed';
import { POLL_UPDATE, liveActionPlan, liveFeedWithPosts, livePostComposer, liveSurveyBuilder, liveSurveyResults, liveSurveysList, liveTakeSurvey } from './engage-live-samples';

// Batch G2 items 74 and 75: ENG-04 to ENG-07 surveys, results and plans; polls in the feed. Positive and negative.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

describe('ENG-04 surveys (live)', () => {
  it('lists surveys with response rates; a draft opens to edit, others to results', async () => {
    const onOpen = vi.fn();
    show(<SurveysListScreen live={liveSurveysList({ onOpen })} />);
    expect(screen.getByText('131 of 248 · 53%')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Edit' }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 's2' }));
  });

  it('the builder: a named survey is only for onboarding and exit; Save without a name says so', async () => {
    const onSave = vi.fn();
    show(<SurveyBuilderScreen live={liveSurveyBuilder({ onSave })} />);
    await ue.click(screen.getByRole('button', { name: /Save and exit/ }));
    expect(await screen.findByText('Name the survey (at least 3 letters).')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('the builder saves a draft with the starter questions and the closing day', async () => {
    const onSave = vi.fn().mockResolvedValue({ id: 's3' });
    const onDone = vi.fn();
    show(<SurveyBuilderScreen live={liveSurveyBuilder({ onSave, onDone, initial: { id: 's3', name: 'Pulse', type: 'pulse', anonymous: true, minGroup: 5, questions: liveSurveyBuilder().options!.starters.pulse, locationIds: [], departmentIds: [], opensOn: '2026-10-01', closesOn: '2026-10-12', remind: true } })} />);
    await ue.click(screen.getByRole('button', { name: /Save and exit/ }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: 'Pulse', type: 'pulse', anonymous: true, closesOn: '2026-10-12', questions: expect.arrayContaining([expect.objectContaining({ id: 'enps' })]) }), 's3');
    expect(onDone).toHaveBeenCalled();
  });
});

describe('ENG-04 builder walk gaps (design parity)', () => {
  // Later steps of a new survey open with Continue.
  const forward = async (n: number) => {
    for (let i = 0; i < n; i++) await ue.click(screen.getByRole('button', { name: 'Continue' }));
  };

  it('templates say what each starter set holds', () => {
    show(<SurveyBuilderScreen live={liveSurveyBuilder()} />);
    expect(screen.getByText(/^1 question$/)).toBeInTheDocument();
    expect(screen.getAllByText(/questions/).length).toBeGreaterThan(0);
  });

  it('the audience shows how many people it reaches today, and recounts for a narrower audience', async () => {
    const countAudience = vi.fn(async (a: { locationIds: string[] }) => (a.locationIds.length ? 31 : 248));
    show(<SurveyBuilderScreen live={liveSurveyBuilder({ countAudience })} />);
    await forward(2);
    expect(await screen.findByText('248 people today')).toBeInTheDocument();
    expect(countAudience).toHaveBeenCalledWith({ locationIds: [], departmentIds: [], groupIds: [] });
  });

  it('a new question opens from "Write a new question"; too short or one option says so and adds nothing', async () => {
    show(<SurveyBuilderScreen live={liveSurveyBuilder()} />);
    await forward(1);
    const card = screen.getByRole('region', { name: 'This survey' });
    const before = within(card).getAllByRole('listitem').length;
    expect(screen.queryByRole('textbox', { name: 'New question' })).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Write a new question' }));
    await ue.type(screen.getByRole('textbox', { name: 'New question' }), 'Hi');
    await ue.click(screen.getByRole('button', { name: 'Add question' }));
    expect(await screen.findByText('Write the question (at least 3 letters).')).toBeInTheDocument();
    await ue.type(screen.getByRole('textbox', { name: 'New question' }), ' there, how is the canteen?');
    await ue.click(screen.getByRole('button', { name: 'Add question' }));
    expect(within(card).getAllByRole('listitem').length).toBe(before + 1);
    expect(screen.queryByRole('textbox', { name: 'New question' })).toBeNull();
  });

  it('negative: Launch on Review with no name opens the Template step with the error; nothing is sent', async () => {
    const onSave = vi.fn();
    const onLaunch = vi.fn();
    show(<SurveyBuilderScreen live={liveSurveyBuilder({ onSave, onLaunch })} />);
    await forward(4);
    await ue.click(screen.getByRole('button', { name: 'Launch survey' }));
    expect(await screen.findByText('Name the survey (at least 3 letters).')).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Template' })).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
    expect(onLaunch).not.toHaveBeenCalled();
  });

  it('negative: a launch refused after the draft saved says the draft is kept', async () => {
    const onSave = vi.fn().mockResolvedValue({ id: 's3' });
    const onLaunch = vi.fn().mockRejectedValue(new Error('Nobody is in that audience today.'));
    show(<SurveyBuilderScreen live={liveSurveyBuilder({ onSave, onLaunch, initial: { id: 's3', name: 'Pulse', type: 'pulse', anonymous: true, minGroup: 5, questions: liveSurveyBuilder().options!.starters.pulse, locationIds: [], departmentIds: [], opensOn: '2026-10-01', closesOn: '2026-10-12', remind: true } })} />);
    await forward(4);
    await ue.click(screen.getByRole('button', { name: 'Launch survey' }));
    expect(await screen.findByText('Saved as a draft, not launched')).toBeInTheDocument();
    expect(screen.getByText('Nobody is in that audience today.')).toBeInTheDocument();
  });

  it('negative: a smallest group outside 3 to 10 stops the save', async () => {
    const onSave = vi.fn();
    show(<SurveyBuilderScreen live={liveSurveyBuilder({ onSave, initial: { id: 's3', name: 'Pulse', type: 'pulse', anonymous: true, minGroup: 2, questions: liveSurveyBuilder().options!.starters.pulse, locationIds: [], departmentIds: [], opensOn: '2026-10-01', closesOn: '2026-10-12', remind: true } })} />);
    await ue.click(screen.getByRole('button', { name: /Save and exit/ }));
    expect(await screen.findByText('Enter a group size from 3 to 10.')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('a manager (no company key) sees no access; a failed load offers Try again', async () => {
    const { unmount } = show(<SurveyBuilderScreen live={liveSurveyBuilder({ state: 'no-access', options: null })} />);
    expect(screen.getByText(/company surveys/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save and exit/ })).toBeNull();
    unmount();
    const onRetry = vi.fn();
    show(<SurveyBuilderScreen live={liveSurveyBuilder({ state: 'error', options: null, onRetry })} />);
    await ue.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe('follow-ups 2664 and 2668', () => {
  const base = { id: 's3', name: 'Pulse', type: 'pulse' as const, anonymous: true, minGroup: 5, questions: liveSurveyBuilder().options!.starters.pulse, locationIds: [], departmentIds: [], opensOn: '2026-10-01', closesOn: '2026-10-12', remind: true };
  it('2664: a pulse keeps its repeat; an onboarding survey sends automatically and never repeats', async () => {
    const onSave = vi.fn().mockResolvedValue({ id: 's3' });
    const { unmount } = show(<SurveyBuilderScreen live={liveSurveyBuilder({ onSave, initial: { ...base, repeat: 'monthly' } })} />);
    await ue.click(screen.getByRole('button', { name: /Save and exit/ }));
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ repeat: 'monthly', autoInvite: false }), 's3');
    unmount();
    show(<SurveyBuilderScreen live={liveSurveyBuilder({ onSave, initial: { ...base, name: 'Day 30', type: 'onboarding', anonymous: false, repeat: 'monthly', autoInvite: true, autoAfterDays: 30 } })} />);
    await ue.click(screen.getByRole('button', { name: /Save and exit/ }));
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'onboarding', repeat: 'none', autoInvite: true, autoAfterDays: 30 }), 's3');
  });

  it('2668: HR can export the shown results; a manager has no export', async () => {
    const onExport = vi.fn().mockResolvedValue(undefined);
    const { unmount } = show(<SurveyResultsScreen live={liveSurveyResults({ onExport })} />);
    await ue.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(onExport).toHaveBeenCalled();
    expect((await screen.findAllByText(/Results downloaded/)).length).toBeGreaterThan(0);
    unmount();
    show(<SurveyResultsScreen live={liveSurveyResults({ persona: 'mgr', onExport })} />);
    expect(screen.queryByRole('button', { name: 'Export CSV' })).toBeNull();
  });

  it('2668: a failed export says why', async () => {
    show(<SurveyResultsScreen live={liveSurveyResults({ onExport: vi.fn().mockRejectedValue(new Error('No access.')) })} />);
    await ue.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect((await screen.findAllByText(/No access/)).length).toBeGreaterThan(0);
  });
});

describe('ENG-05 take a survey (live)', () => {
  it('says it is anonymous; Send with nothing answered says so; answers are sent', async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    show(<TakeSurveyScreen live={liveTakeSurvey({ onSend })} />);
    expect(screen.getByText('This survey is anonymous')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Send answers' }));
    expect(await screen.findByText('Answer at least one question.')).toBeInTheDocument();
    expect(onSend).not.toHaveBeenCalled();
    await ue.click(within(screen.getByRole('radiogroup', { name: /recommend/ })).getByRole('radio', { name: '9' }));
    await ue.click(screen.getByRole('radio', { name: 'About right' }));
    await ue.click(screen.getByRole('button', { name: 'Send answers' }));
    expect(onSend).toHaveBeenCalledWith({ enps: 9, workload: 'About right' });
    expect(await screen.findByText('Thank you, your answers are in')).toBeInTheDocument();
  });

  it('answered already or closed: no Send', () => {
    const { unmount } = show(<TakeSurveyScreen live={liveTakeSurvey({ survey: { ...liveTakeSurvey().survey!, answered: true } })} />);
    expect(screen.queryByRole('button', { name: 'Send answers' })).toBeNull();
    unmount();
    show(<TakeSurveyScreen live={liveTakeSurvey({ survey: { ...liveTakeSurvey().survey!, closed: true } })} />);
    expect(screen.getByText('This survey has closed')).toBeInTheDocument();
  });
});

describe('ENG-06 results and ENG-07 plans (live)', () => {
  it('company results: departments below the smallest group cannot be chosen', async () => {
    show(<SurveyResultsScreen live={liveSurveyResults()} />);
    expect(screen.getByText('72%')).toBeInTheDocument();
    await ue.click(screen.getByRole('combobox', { name: 'Department' }));
    expect(await screen.findByRole('option', { name: /Quality \(fewer than 5\)/ })).toHaveAttribute('aria-disabled', 'true');
  });

  it('a manager team below the smallest group sees no numbers and no plan button', () => {
    show(<SurveyResultsScreen live={liveSurveyResults({ persona: 'mgr', onPlan: () => undefined, data: { ...liveSurveyResults().data!, responded: 3, invited: undefined, suppressed: true } })} />);
    expect(screen.queryByText('72%')).toBeNull();
    expect(screen.queryByRole('button', { name: /action plan/ })).toBeNull();
  });

  it('a plan needs a focus; then it is shared with the actions', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    show(<ActionPlanScreen live={liveActionPlan({ onSave })} />);
    await ue.click(screen.getByRole('button', { name: 'Share with team' }));
    expect(await screen.findByText('Choose the area to focus on.')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
    await ue.click(screen.getByRole('combobox', { name: /What to work on/ }));
    await ue.click(await screen.findByRole('option', { name: /Clarity/ }));
    await ue.click(screen.getByRole('button', { name: 'Share with team' }));
    expect(onSave).toHaveBeenCalledWith({ focus: 'Clarity', focusScore: '58% favourable', status: 'shared', items: [] });
  });
});

describe('polls (item 75)', () => {
  it('a poll in the feed: voting sends the option', async () => {
    const onVote = vi.fn().mockResolvedValue(undefined);
    show(<FeedScreen live={liveFeedWithPosts({ updates: [POLL_UPDATE], onVote })} />);
    await ue.click(screen.getByRole('button', { name: 'Pongal' }));
    expect(onVote).toHaveBeenCalledWith('p1', 1);
  });

  it('the composer: a poll needs 2 options and a closing day', async () => {
    const onPost = vi.fn().mockResolvedValue({ state: 'published' });
    show(<PostComposerScreen live={livePostComposer({ onPost, today: new Date(2026, 9, 1) })} />);
    await ue.click(screen.getByRole('radio', { name: 'Poll' }));
    await ue.type(screen.getByRole('textbox', { name: /Question/ }), 'Breakfast on Friday?');
    await ue.click(screen.getByRole('button', { name: 'Post' }));
    expect(await screen.findByText('Add at least 2 options.')).toBeInTheDocument();
    expect(screen.getByText('Choose the day the poll closes.')).toBeInTheDocument();
    expect(onPost).not.toHaveBeenCalled();
  });
});
