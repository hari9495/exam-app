import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { ScoreReportScreen, TestBuilderScreen } from './bank-tests';
import { zonedMoment } from './tests-live';
import { BUILDER_TEST, BUILDER_WAITING, COMPANY_SKILLS, JD_PLAN, liveBuilder, liveReport } from './tests-live-samples';
import { timeSettingsListChanges, type TimeSettingsData } from '../settings/time-settings-live';

// AS-2 (answers 2007, 2008, 2123): the designed test builder and score report with live data.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const wrap = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
/** Continue through the builder to the review step (the checklist and the approver). */
const toReview = async () => {
  for (let i = 0; i < 8 && !screen.queryByRole('list', { name: 'Publish checks' }); i++) await ue.click(screen.getByRole('button', { name: /^(Continue|Review)/ }));
};
/** Continue through the builder until a radio named like `name` shows (the proctoring step). */
const toRadio = async (name: RegExp) => {
  for (let i = 0; i < 6 && !screen.queryByRole('radio', { name }); i++) await ue.click(screen.getByRole('button', { name: /^Continue/ }));
  return screen.getByRole('radio', { name });
};

describe('PRC-04 test builder (live)', () => {
  it('lists every pre-publish check on the review step, the pool below depth and the approver the test needs', async () => {
    wrap(<TestBuilderScreen live={liveBuilder()} />);
    expect(screen.queryByRole('list', { name: 'Publish checks' })).toBeNull();
    await toReview();
    const checks = screen.getByRole('list', { name: 'Publish checks' });
    expect(within(checks).getByText('Section "SQL" pool requires 8 matching questions, only 5 available')).toBeInTheDocument();
    expect(within(checks).getAllByText('Blocks publishing')).toHaveLength(2);
    expect(screen.getByText('For more than 500 candidates')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask for approval' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
  });

  it('negative: Publish with a check failing says why and sends nothing', async () => {
    const onPublish = vi.fn().mockResolvedValue(undefined);
    wrap(<TestBuilderScreen live={liveBuilder({ onPublish })} />);
    for (let i = 0; i < 6 && !screen.queryByRole('button', { name: 'Publish' }); i++) await ue.click(screen.getByRole('button', { name: /Continue|Review/ }));
    await ue.click(screen.getByRole('button', { name: 'Publish' }));
    expect(onPublish).not.toHaveBeenCalled();
    expect(await screen.findAllByText('Section "SQL" pool requires 8 matching questions, only 5 available')).not.toHaveLength(0);
  });

  it('the second person approves a test waiting for them, with a toast', async () => {
    const onApprove = vi.fn().mockResolvedValue(undefined);
    wrap(<TestBuilderScreen live={liveBuilder({ test: BUILDER_WAITING, onApprove })} />);
    await toReview();
    expect(screen.getByText('Waiting for approval (asked by Meera Iyer)')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Approve' }));
    expect(onApprove).toHaveBeenCalled();
    expect(await screen.findAllByText('Test approved')).not.toHaveLength(0);
  });

  it('negative: a refused approval shows the server\'s reason on the page', async () => {
    const onApprove = vi.fn().mockRejectedValue(new Error('Another person approves this test: not the one who asked, and not its author.'));
    wrap(<TestBuilderScreen live={liveBuilder({ test: BUILDER_WAITING, onApprove })} />);
    await toReview();
    await ue.click(screen.getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('Another person approves this test: not the one who asked, and not its author.')).toBeInTheDocument();
  });

  it('picking a mode sets it; a test set switch by switch says so; a locked test refuses with a note', async () => {
    const onSetMode = vi.fn().mockResolvedValue(undefined);
    const { unmount } = wrap(<TestBuilderScreen live={liveBuilder({ test: { ...BUILDER_WAITING, proctoringMode: 'custom' }, onSetMode })} />);
    const record = await toRadio(/Record & review/);
    expect(screen.getByText('Set switch by switch')).toBeInTheDocument();
    await ue.click(record);
    expect(onSetMode).toHaveBeenCalledWith('record');
    unmount();
    const locked = vi.fn();
    wrap(<TestBuilderScreen live={liveBuilder({ test: { ...BUILDER_TEST, status: 'published', editable: false }, onSetMode: locked })} />);
    await ue.click(await toRadio(/^Open/));
    expect(locked).not.toHaveBeenCalled();
    expect(await screen.findAllByText('This test is locked. Copy it to change proctoring.')).not.toHaveLength(0);
  });

  it('answer 2153: the Sections step renames, reweights, adds and removes sections; negative: no name, no new section', async () => {
    const onSaveSection = vi.fn().mockResolvedValue(undefined);
    const onAddSection = vi.fn().mockResolvedValue(undefined);
    const onDeleteSection = vi.fn().mockResolvedValue(undefined);
    wrap(<TestBuilderScreen live={liveBuilder({ onSaveSection, onAddSection, onDeleteSection, onSavePool: vi.fn() })} />);
    const name = screen.getByRole('textbox', { name: 'Name of Aptitude' });
    await ue.clear(name);
    await ue.type(name, 'Reasoning');
    const weight = screen.getByRole('textbox', { name: 'Weight of Aptitude' });
    await ue.clear(weight);
    await ue.type(weight, '40');
    expect(screen.getByText('110 %')).toBeInTheDocument();
    await ue.click(screen.getAllByRole('button', { name: 'Save' })[0]!);
    expect(onSaveSection).toHaveBeenCalledWith('s1', { title: 'Reasoning', weightPercent: 40 });
    await ue.click(screen.getByRole('button', { name: 'Add section' }));
    expect(screen.getByText('Give the section a name.')).toBeInTheDocument();
    expect(onAddSection).not.toHaveBeenCalled();
    await ue.type(screen.getByRole('textbox', { name: /New section/ }), 'Spring');
    await ue.click(screen.getByRole('button', { name: 'Add section' }));
    expect(onAddSection).toHaveBeenCalledWith('Spring');
    await ue.click(screen.getAllByRole('button', { name: 'Remove' })[2]!);
    await ue.click(screen.getByRole('button', { name: 'Remove section' }));
    expect(onDeleteSection).toHaveBeenCalledWith('s3');
  });

  it('answer 2153: the Blueprint step changes how many a pool draws and at what difficulty; a locked test cannot', async () => {
    const onSavePool = vi.fn().mockResolvedValue(undefined);
    const { unmount } = wrap(<TestBuilderScreen live={liveBuilder({ onSavePool, onSaveSection: vi.fn(), onAddSection: vi.fn(), onDeleteSection: vi.fn() })} />);
    await ue.click(screen.getByRole('button', { name: /^Continue/ }));
    const drawn = screen.getByRole('textbox', { name: 'Questions drawn in SQL' });
    await ue.clear(drawn);
    await ue.type(drawn, '5');
    await ue.click(within(screen.getByRole('table')).getAllByRole('button', { name: 'Save' })[1]!);
    expect(onSavePool).toHaveBeenCalledWith('s3', { poolSize: 5, poolDifficulty: 'hard' });
    unmount();
    wrap(<TestBuilderScreen live={liveBuilder({ test: { ...BUILDER_TEST, editable: false }, onSavePool, onSaveSection: vi.fn(), onAddSection: vi.fn(), onDeleteSection: vi.fn() })} />);
    expect(screen.queryByRole('textbox', { name: 'Name of Aptitude' })).toBeNull();
    await ue.click(screen.getByRole('button', { name: /^Continue/ }));
    expect(screen.getByRole('table', { name: /^Blueprint/ })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Questions drawn in SQL' })).toBeNull();
  });

  it('answer 2151: a job description proposes skills; an unmapped skill blocks the draft until mapped; then it is created', async () => {
    const onProposeFromJd = vi.fn().mockResolvedValue(JD_PLAN);
    const onCreateFromJd = vi.fn().mockResolvedValue(undefined);
    wrap(<TestBuilderScreen live={liveBuilder({ test: null, skills: COMPANY_SKILLS, onProposeFromJd, onCreateFromJd })} />);
    await ue.click(screen.getByRole('tab', { name: 'Build from job description' }));
    expect(screen.getByRole('button', { name: 'Find the skills' })).toBeDisabled();
    await ue.type(screen.getByRole('textbox', { name: /Job description/ }), 'Senior backend developer, Java 17, Spring Boot and SQL for our distributor app.');
    await ue.click(screen.getByRole('button', { name: 'Find the skills' }));
    expect(onProposeFromJd).toHaveBeenCalledWith('Senior backend developer, Java 17, Spring Boot and SQL for our distributor app.');
    expect(await screen.findByText('Not in your library')).toBeInTheDocument();
    await ue.type(screen.getByRole('textbox', { name: 'Test name' }), 'Backend L3');
    await ue.click(screen.getByRole('button', { name: 'Create draft test' }));
    expect(screen.getByText(/Map the skill not in your library/)).toBeInTheDocument();
    expect(onCreateFromJd).not.toHaveBeenCalled();
    await ue.click(screen.getByRole('combobox', { name: 'Your skill for Spring' }));
    await ue.click(await screen.findByRole('option', { name: 'Spring Boot' }));
    await ue.click(screen.getByRole('button', { name: 'Create draft test' }));
    expect(onCreateFromJd).toHaveBeenCalledWith({ title: 'Backend L3', level: 'hard', total: 20, skills: [{ tagId: 'k1', percent: 50 }, { tagId: 'k2', percent: 30 }, { tagId: 'k3', percent: 20 }] });
  });

  it('negative: without the AI setting there is no job description tab', () => {
    wrap(<TestBuilderScreen live={liveBuilder({ test: null })} />);
    expect(screen.queryByRole('tab', { name: 'Build from job description' })).toBeNull();
  });

  it('negative: a new test without a name is not created; with one it is', async () => {
    const onNew = vi.fn().mockResolvedValue(undefined);
    wrap(<TestBuilderScreen live={liveBuilder({ test: null, onNew })} />);
    await ue.click(screen.getByRole('button', { name: 'Create test' }));
    expect(onNew).not.toHaveBeenCalled();
    expect(screen.getByText('Name the test.')).toBeInTheDocument();
    await ue.type(screen.getByRole('textbox', { name: /New test/ }), 'Data Analyst · L1');
    await ue.click(screen.getByRole('button', { name: 'Create test' }));
    expect(onNew).toHaveBeenCalledWith('Data Analyst · L1');
  });
});

describe('PRC-06 score report (live)', () => {
  it('a test writer sees raw marks; a recruiter does not', () => {
    const { unmount } = wrap(<ScoreReportScreen live={liveReport()} />);
    expect(screen.getByText('58 / 80')).toBeInTheDocument();
    expect(screen.getByText('Passed')).toBeInTheDocument();
    unmount();
    wrap(<ScoreReportScreen live={liveReport({ viewer: 'recruiter' })} />);
    expect(screen.queryByText('58 / 80')).toBeNull();
    expect(screen.getByText('Not shown to recruiters. Compare candidates on the score.')).toBeInTheDocument();
  });

  it('a held result says so (evidence kept) and never shows Passed', () => {
    wrap(<ScoreReportScreen live={liveReport({ report: { ...liveReport().report!, releaseOverride: 'held', released: false } })} />);
    expect(screen.getByText('Result held')).toBeInTheDocument();
    expect(screen.getByText('Held while it is reviewed')).toBeInTheDocument();
    expect(screen.queryByText('Passed')).toBeNull();
  });

  it('fits the laptop: the header stays, the alerts and scores scroll inside (FillPage)', () => {
    wrap(<ScoreReportScreen live={liveReport({ report: { ...liveReport().report!, released: false, underReview: true } })} />);
    const body = screen.getByRole('region', { name: 'Score report' });
    expect(body.parentElement).toHaveClass('yx-fill');
    expect(within(body).getByText('Under integrity review')).toBeInTheDocument();
    expect(within(body).queryByRole('heading', { name: 'Arjun Nair' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Arjun Nair' })).toBeInTheDocument();
  });

  it('negative: while loading there is no scroll region', () => {
    wrap(<ScoreReportScreen live={liveReport({ state: 'loading', report: null })} />);
    expect(screen.queryByRole('region', { name: 'Score report' })).toBeNull();
  });
});

describe('PRC-06 release, hold and certificate for one candidate (answer 3218, W-022d)', () => {
  const R = liveReport().report!;
  it('holds a released result after a confirm, then says so', async () => {
    const onHold = vi.fn().mockResolvedValue(undefined);
    wrap(<ScoreReportScreen live={liveReport({ onHold, onRelease: vi.fn() })} />);
    // Released already: only Hold is offered.
    expect(screen.queryByRole('button', { name: 'Release result' })).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Hold result' }));
    expect(screen.getByRole('dialog', { name: "Hold Arjun Nair's result?" })).toBeInTheDocument();
    await ue.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hold result' }));
    expect(onHold).toHaveBeenCalledTimes(1);
    expect(await screen.findAllByText('Result held')).not.toHaveLength(0);
  });

  it("under integrity review: no Release, the review is linked, and Hold stays", async () => {
    const onOpenReview = vi.fn();
    const onHold = vi.fn().mockResolvedValue(undefined);
    wrap(<ScoreReportScreen live={liveReport({ report: { ...R, released: false, underReview: true }, onRelease: vi.fn(), onHold, onOpenReview })} />);
    expect(screen.getByText('Under integrity review')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Release result' })).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Open the review' }));
    expect(onOpenReview).toHaveBeenCalledTimes(1);
    await ue.click(screen.getByRole('button', { name: 'Hold result' }));
    await ue.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hold result' }));
    expect(onHold).toHaveBeenCalledTimes(1);
  });

  it("negative: not under review, the same unreleased result offers Release and no review notice", () => {
    wrap(<ScoreReportScreen live={liveReport({ report: { ...R, released: false, underReview: false }, onRelease: vi.fn(), onHold: vi.fn(), onOpenReview: vi.fn() })} />);
    expect(screen.getByRole('button', { name: 'Release result' })).toBeInTheDocument();
    expect(screen.queryByText('Under integrity review')).toBeNull();
  });

  it('releases a held result; a failed release says why and nothing is claimed', async () => {
    const onRelease = vi.fn().mockRejectedValueOnce(new Error('Verify it is you to release results.')).mockResolvedValueOnce(undefined);
    wrap(<ScoreReportScreen live={liveReport({ report: { ...R, releaseOverride: 'held', released: false }, onRelease, onHold: vi.fn() })} />);
    expect(screen.queryByRole('button', { name: 'Hold result' })).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Release result' }));
    await ue.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Release result' }));
    expect(await screen.findByText('Verify it is you to release results.')).toBeInTheDocument();
    expect(screen.queryByText('Result released')).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Release result' }));
    await ue.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Release result' }));
    expect(onRelease).toHaveBeenCalledTimes(2);
    expect(await screen.findAllByText('Result released')).not.toHaveLength(0);
  });

  it('negative: no permission, an unmarked result, a fail or a held result offers nothing it cannot do', () => {
    const { unmount } = wrap(<ScoreReportScreen live={liveReport()} />);
    expect(screen.queryByRole('button', { name: /result|certificate/i })).toBeNull();
    unmount();
    const u2 = wrap(<ScoreReportScreen live={liveReport({ report: { ...R, passFail: null, released: false }, onRelease: vi.fn(), onHold: vi.fn(), onCertificate: vi.fn() })} />);
    expect(screen.queryByRole('button', { name: /result|certificate/i })).toBeNull();
    u2.unmount();
    const u3 = wrap(<ScoreReportScreen live={liveReport({ report: { ...R, passFail: 'fail' }, onCertificate: vi.fn() })} />);
    expect(screen.queryByRole('button', { name: 'Download certificate' })).toBeNull();
    u3.unmount();
    wrap(<ScoreReportScreen live={liveReport({ report: { ...R, releaseOverride: 'held', released: false }, onCertificate: vi.fn() })} />);
    expect(screen.queryByRole('button', { name: 'Download certificate' })).toBeNull();
  });

  it("a test writer downloads a passing candidate's certificate", async () => {
    const onCertificate = vi.fn().mockResolvedValue(undefined);
    wrap(<ScoreReportScreen live={liveReport({ onCertificate })} />);
    await ue.click(screen.getByRole('button', { name: 'Download certificate' }));
    expect(onCertificate).toHaveBeenCalledTimes(1);
  });

  it('a 0 % section is drawn at 0, not "No data for this period"', () => {
    wrap(<ScoreReportScreen live={liveReport({ report: { ...R, percentage: 0, passFail: 'fail', sections: [{ title: 'Aptitude', percentage: 0 }, { title: 'Java', percentage: 0 }] } })} />);
    expect(screen.queryByText('No data for this period.')).toBeNull();
    expect(screen.getByRole('img', { name: 'Aptitude: 0' })).toBeInTheDocument();
  });
});

describe('Settings 6.5 collections that need a second approver (answer 2123)', () => {
  const data = { registry: { 'asmt.bank.second_approver_collections': { label: 'x', values: [], default: '', text: { maxLength: 500 } }, 'asmt.retention': { label: 'y', values: ['30'], default: '30' } } } as unknown as TimeSettingsData;
  it('saves the table rows as the comma list, without blanks, repeats or commas inside a name', () => {
    expect(timeSettingsListChanges({ 'asmt.bank.second_approver_collections': [['Food safety'], [' Java, coding '], [''], ['Food safety']] }, data)).toEqual([{ key: 'asmt.bank.second_approver_collections', value: 'Food safety,Java coding' }]);
  });
  it('negative: rows for a setting that is not a list are ignored', () => {
    expect(timeSettingsListChanges({ 'asmt.retention': [['90']], unknown: [['x']] }, data)).toEqual([]);
  });

  it('2267: a published test offers the live console to a proctor; a draft or a non-proctor does not', async () => {
    const onLiveConsole = vi.fn();
    const { unmount } = wrap(<TestBuilderScreen live={liveBuilder({ test: { ...BUILDER_TEST, status: 'published' }, onLiveConsole })} />);
    await ue.click(screen.getByRole('button', { name: 'Live console' }));
    expect(onLiveConsole).toHaveBeenCalled();
    unmount();
    const draft = wrap(<TestBuilderScreen live={liveBuilder({ test: BUILDER_TEST, onLiveConsole })} />);
    expect(screen.queryByRole('button', { name: 'Live console' })).toBeNull();
    draft.unmount();
    wrap(<TestBuilderScreen live={liveBuilder({ test: { ...BUILDER_TEST, status: 'published' } })} />);
    expect(screen.queryByRole('button', { name: 'Live console' })).toBeNull();
  });

  it('2272: the proctoring step turns an AI-allowed test on; negative: a locked test refuses and sends nothing', async () => {
    const onSetAiAllowed = vi.fn().mockResolvedValue(undefined);
    const { unmount } = wrap(<TestBuilderScreen live={liveBuilder({ onSetAiAllowed })} />);
    await toRadio(/^Open/);
    await ue.click(screen.getByRole('switch', { name: /AI-allowed test/ }));
    expect(onSetAiAllowed).toHaveBeenCalledWith(true);
    unmount();
    const locked = vi.fn();
    wrap(<TestBuilderScreen live={liveBuilder({ test: { ...BUILDER_TEST, editable: false, aiAllowed: true }, onSetAiAllowed: locked })} />);
    await toRadio(/^Open/);
    expect(screen.getByRole('switch', { name: /AI-allowed test/ })).toBeChecked();
    await ue.click(screen.getByRole('switch', { name: /AI-allowed test/ }));
    expect(locked).not.toHaveBeenCalled();
    expect(await screen.findAllByText(/This test is locked/)).not.toHaveLength(0);
  });
});

// Answer 2284: the question and skills pickers in the designed Sections step (the older editor is retired).
describe('PRC-04 Sections step pickers', () => {
  it('a fixed section adds a bank question, takes one out and saves the chosen ones', async () => {
    const onSetQuestions = vi.fn().mockResolvedValue(undefined);
    const onLoadChoices = vi.fn(liveBuilder().onLoadChoices!);
    wrap(<TestBuilderScreen live={liveBuilder({ onSetQuestions, onLoadChoices })} />);
    await ue.click(screen.getByRole('button', { name: 'Questions' }));
    const d = await screen.findByRole('dialog', { name: 'Questions in Aptitude' });
    expect(await within(d).findByText(/A train 120 m long/)).toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: /^Add: What does Collectors/ }));
    await ue.click(within(d).getByRole('button', { name: /^Take out: A train/ }));
    await ue.click(within(d).getByRole('button', { name: 'Save 1 question' }));
    expect(onSetQuestions).toHaveBeenCalledWith('s1', ['q2']);
    expect(onLoadChoices).toHaveBeenCalledWith('s1', { search: '', difficulty: null, tagId: null });
  });

  it('a pool section saves its skills, draw and difficulty; negative: no skill is refused and nothing is sent', async () => {
    const onSetPool = vi.fn().mockResolvedValue(undefined);
    wrap(<TestBuilderScreen live={liveBuilder({ onSetPool, test: { ...BUILDER_TEST, sections: BUILDER_TEST.sections.map((s) => (s.id === 's2' ? { ...s, poolTagIds: [] } : s)) } })} />);
    await ue.click(screen.getAllByRole('button', { name: 'Skills' })[0]!);
    const d = await screen.findByRole('dialog', { name: 'Questions in Java' });
    await ue.click(within(d).getByRole('button', { name: 'Save the pool' }));
    expect(within(d).getByText('Choose at least one skill.')).toBeInTheDocument();
    expect(onSetPool).not.toHaveBeenCalled();
    await ue.click(within(d).getByRole('combobox', { name: 'Skills' }));
    await ue.click(await screen.findByRole('option', { name: 'Java streams' }));
    await ue.keyboard('{Escape}');
    await ue.click(within(screen.getByRole('dialog', { name: 'Questions in Java' })).getByRole('button', { name: 'Save the pool' }));
    expect(onSetPool).toHaveBeenCalledWith('s2', { tagIds: ['k1'], poolSize: 10, poolDifficulty: 'medium' });
  });

  it('negative: a refused save says why; a locked test has no pickers', async () => {
    const onSetQuestions = vi.fn().mockRejectedValue(new Error('These questions are already used in another section of this exam'));
    const { unmount } = wrap(<TestBuilderScreen live={liveBuilder({ onSetQuestions })} />);
    await ue.click(screen.getByRole('button', { name: 'Questions' }));
    const d = await screen.findByRole('dialog', { name: 'Questions in Aptitude' });
    await within(d).findByText(/A train 120 m long/);
    await ue.click(within(d).getByRole('button', { name: 'Save 1 question' }));
    expect(await within(d).findByText(/already used in another section/)).toBeInTheDocument();
    unmount();
    wrap(<TestBuilderScreen live={liveBuilder({ test: { ...BUILDER_TEST, status: 'published', editable: false } })} />);
    expect(screen.queryByRole('button', { name: 'Questions' })).toBeNull();
  });
});

// Answer 2287: Restore on an archived test, for test writers.
describe('PRC-04 archived test', () => {
  it('says it is archived and restores it after a confirmation', async () => {
    const onRestore = vi.fn().mockResolvedValue(undefined);
    wrap(<TestBuilderScreen live={liveBuilder({ onRestore, test: { ...BUILDER_TEST, status: 'archived', editable: false } })} />);
    expect(screen.getByText('This test is archived')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Restore' }));
    const d = screen.getByRole('dialog', { name: /Restore Java Backend Developer/ });
    await ue.click(within(d).getByRole('button', { name: 'Restore' }));
    expect(onRestore).toHaveBeenCalled();
  });
  it('negative: without the key there is no Restore; a refusal says why; a live test has none', async () => {
    const { unmount } = wrap(<TestBuilderScreen live={liveBuilder({ test: { ...BUILDER_TEST, status: 'archived', editable: false } })} />);
    expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull();
    unmount();
    const onRestore = vi.fn().mockRejectedValue(new Error('This test is not archived.'));
    const r2 = wrap(<TestBuilderScreen live={liveBuilder({ onRestore, test: { ...BUILDER_TEST, status: 'archived', editable: false } })} />);
    await ue.click(screen.getByRole('button', { name: 'Restore' }));
    await ue.click(within(screen.getByRole('dialog', { name: /Restore/ })).getByRole('button', { name: 'Restore' }));
    expect(await screen.findByText('This test is not archived.')).toBeInTheDocument();
    r2.unmount();
    wrap(<TestBuilderScreen live={liveBuilder({ onRestore })} />);
    expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull();
  });
});

describe('PRC-04 per-test settings, Unpublish and Archive (answer 3218, W-022c)', () => {
  const SETTINGS = { window: { start: '2027-01-10T04:30:00.000Z', end: '2027-01-12T12:30:00.000Z' }, shuffle: false, releaseMode: 'immediate', feedback: 'pass_fail', certificate: false, ipRange: null, safeExamBrowser: false, faceCheck: false, facePolicy: 'retry_then_allow', strikeLimit: 3 };
  const withSettings = (over: Partial<typeof BUILDER_TEST> = {}) => ({ ...BUILDER_TEST, settings: { ...SETTINGS }, ...over });
  /** Continue until the step titled `title` is the current one. */
  const toStep = async (title: RegExp) => {
    const current = () => within(screen.getByRole('navigation', { name: 'Build test steps' })).getByRole('button', { name: title }).getAttribute('aria-current') === 'step';
    for (let i = 0; i < 8 && !current(); i++) await ue.click(screen.getByRole('button', { name: /^Continue/ }));
  };

  it('timing: shuffle and the window are saved with the older builder\'s fields', async () => {
    const onSaveSettings = vi.fn().mockResolvedValue(undefined);
    wrap(<TestBuilderScreen live={liveBuilder({ test: withSettings(), onSaveSettings })} />);
    await toStep(/^Timing and navigation/);
    const box = screen.getByRole('region', { name: 'When and in what order' });
    await ue.click(within(box).getByRole('switch', { name: /Shuffle for each candidate/ }));
    await ue.click(within(box).getByRole('button', { name: 'Save' }));
    expect(onSaveSettings).toHaveBeenCalledWith({ schedulingEnabled: true, availabilityWindowStart: new Date(SETTINGS.window.start).toISOString(), availabilityWindowEnd: new Date(SETTINGS.window.end).toISOString(), randomizeOrder: true });
    expect(await screen.findAllByText('Timing saved')).not.toHaveLength(0);
  });

  // Coordinator, 9 Dec 2026: window times are the company's clock (India default Asia/Kolkata), named beside the fields.
  it('window times: a recruiter whose browser is in another zone sees and saves company time (IST)', async () => {
    const was = process.env.TZ;
    process.env.TZ = 'America/Los_Angeles';
    try {
      const onSaveSettings = vi.fn().mockResolvedValue(undefined);
      wrap(<TestBuilderScreen live={liveBuilder({ test: withSettings(), onSaveSettings })} />);
      await toStep(/^Timing and navigation/);
      const box = screen.getByRole('region', { name: 'When and in what order' });
      // 04:30 UTC is 10:00 in India (20:30 the day before on the browser's own clock).
      const opens = within(box).getByLabelText('Opens at (IST)');
      expect(opens).toHaveValue('10:00');
      expect(within(box).getByLabelText('Closes at (IST)')).toHaveValue('18:00');
      expect(within(box).getAllByText('IST')).toHaveLength(2);
      fireEvent.change(opens, { target: { value: '11:00' } });
      await ue.click(within(box).getByRole('button', { name: 'Save' }));
      // 11:00 company time on 10 Jan, not 11:00 in Los Angeles (19:00 UTC).
      expect(onSaveSettings).toHaveBeenCalledWith(expect.objectContaining({ availabilityWindowStart: '2027-01-10T05:30:00.000Z', availabilityWindowEnd: '2027-01-12T12:30:00.000Z' }));
    } finally {
      process.env.TZ = was;
    }
  });

  it("zonedMoment reads a day and time on the given zone's clock, daylight saving included; a bad time gives nothing", () => {
    const day = new Date(2027, 0, 10);
    expect(zonedMoment(day, '10:00', 'Asia/Kolkata')?.toISOString()).toBe('2027-01-10T04:30:00.000Z');
    expect(zonedMoment(day, '10:00', 'America/New_York')?.toISOString()).toBe('2027-01-10T15:00:00.000Z');
    expect(zonedMoment(new Date(2027, 6, 10), '10:00', 'America/New_York')?.toISOString()).toBe('2027-07-10T14:00:00.000Z');
    expect(zonedMoment(day, '10', 'Asia/Kolkata')).toBeNull();
    expect(zonedMoment(null, '10:00', 'Asia/Kolkata')).toBeNull();
  });

  it('negative: a window with no days is refused on the page and nothing is sent; switching it off sends no times', async () => {
    const onSaveSettings = vi.fn().mockResolvedValue(undefined);
    wrap(<TestBuilderScreen live={liveBuilder({ test: withSettings({ settings: { ...SETTINGS, window: null } }), onSaveSettings })} />);
    await toStep(/^Timing and navigation/);
    const box = screen.getByRole('region', { name: 'When and in what order' });
    await ue.click(within(box).getByRole('switch', { name: /Only between set times/ }));
    await ue.click(within(box).getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Choose the first and last day and times.')).toBeInTheDocument();
    expect(onSaveSettings).not.toHaveBeenCalled();
    await ue.click(within(box).getByRole('switch', { name: /Only between set times/ }));
    await ue.click(within(box).getByRole('button', { name: 'Save' }));
    expect(onSaveSettings).toHaveBeenCalledWith({ schedulingEnabled: false, randomizeOrder: false });
  });

  it('scoring: release mode, what candidates see and the pass certificate', async () => {
    const onSaveSettings = vi.fn().mockResolvedValue(undefined);
    wrap(<TestBuilderScreen live={liveBuilder({ test: withSettings(), onSaveSettings })} />);
    await toStep(/^Scoring/);
    const box = screen.getByRole('region', { name: 'Results for candidates' });
    await ue.click(within(box).getByRole('radio', { name: 'When we release them' }));
    await ue.click(within(box).getByRole('switch', { name: /Pass certificate/ }));
    await ue.click(within(box).getByRole('button', { name: 'Save' }));
    expect(onSaveSettings).toHaveBeenCalledWith({ resultsReleaseMode: 'manual', feedbackVisibility: 'pass_fail', certificatesEnabled: true });
  });

  it('proctoring: network, Safe Exam Browser, face check and strikes; negative: Open mode leaves the browser lock and strikes off', async () => {
    const onSaveSettings = vi.fn().mockResolvedValue(undefined);
    const { unmount } = wrap(<TestBuilderScreen live={liveBuilder({ test: withSettings(), onSaveSettings })} />);
    await toStep(/^Proctoring/);
    const box = screen.getByRole('region', { name: 'Where and how candidates take it' });
    await ue.type(within(box).getByRole('textbox', { name: /Allowed network/ }), '203.0.113.0/24');
    await ue.click(within(box).getByRole('switch', { name: /Safe Exam Browser required/ }));
    await ue.click(within(box).getByRole('switch', { name: /Face check/ }));
    const strikes = within(box).getByRole('textbox', { name: /Strikes before the attempt ends/ });
    await ue.clear(strikes);
    await ue.type(strikes, '1');
    // Answer 3221: the phone ID check is this test's own choice (here: checked by a person).
    await ue.click(within(box).getByRole('radio', { name: 'Checked by a person' }));
    await ue.click(within(box).getByRole('button', { name: 'Save' }));
    expect(onSaveSettings).toHaveBeenCalledWith({ allowedIpRange: '203.0.113.0/24', lockdownRequired: true, faceVerificationEnabled: true, faceEnrolmentPolicy: 'retry_then_allow', proctoringStrikeLimit: 1, idCheck: 'person' });
    unmount();
    wrap(<TestBuilderScreen live={liveBuilder({ test: withSettings({ proctoringMode: 'open' }), onSaveSettings })} />);
    await toStep(/^Proctoring/);
    const open = screen.getByRole('region', { name: 'Where and how candidates take it' });
    expect(within(open).getByRole('switch', { name: /Safe Exam Browser required/ })).toBeDisabled();
    expect(within(open).getByText('Open mode watches nothing, so nothing counts.')).toBeInTheDocument();
  });

  it('negative: a published test shows its settings read only with no Save', async () => {
    wrap(<TestBuilderScreen live={liveBuilder({ test: withSettings({ status: 'published', editable: false }), onSaveSettings: vi.fn() })} />);
    await toStep(/^Scoring/);
    const box = screen.getByRole('region', { name: 'Results for candidates' });
    expect(within(box).queryByRole('button', { name: 'Save' })).toBeNull();
    expect(within(box).getByRole('switch', { name: /Pass certificate/ })).toBeDisabled();
  });

  it('Unpublish sends a published test nobody started back to a draft; Archive asks first', async () => {
    const onUnpublish = vi.fn().mockResolvedValue(undefined);
    const onArchive = vi.fn().mockResolvedValue(undefined);
    wrap(<TestBuilderScreen live={liveBuilder({ test: withSettings({ status: 'published', editable: false, canUnpublish: true }), onUnpublish, onArchive })} />);
    await ue.click(screen.getByRole('button', { name: 'Unpublish' }));
    expect(onUnpublish).toHaveBeenCalled();
    await ue.click(screen.getByRole('button', { name: 'Archive' }));
    expect(onArchive).not.toHaveBeenCalled();
    await ue.click(within(screen.getByRole('dialog', { name: /Archive Java Backend Developer/ })).getByRole('button', { name: 'Archive' }));
    expect(onArchive).toHaveBeenCalled();
  });

  it('negative: once someone started there is no Unpublish; without the key no Archive; an archived test offers Restore only', async () => {
    const { unmount } = wrap(<TestBuilderScreen live={liveBuilder({ test: withSettings({ status: 'published', editable: false, canUnpublish: false }), onUnpublish: vi.fn(), onArchive: vi.fn() })} />);
    expect(screen.queryByRole('button', { name: 'Unpublish' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Archive' })).toBeInTheDocument();
    unmount();
    const r2 = wrap(<TestBuilderScreen live={liveBuilder({ test: withSettings({ status: 'published', editable: false, canUnpublish: true }) })} />);
    expect(screen.queryByRole('button', { name: 'Unpublish' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Archive' })).toBeNull();
    r2.unmount();
    wrap(<TestBuilderScreen live={liveBuilder({ test: withSettings({ status: 'archived', editable: false }), onArchive: vi.fn(), onRestore: vi.fn() })} />);
    expect(screen.queryByRole('button', { name: 'Archive' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Restore' })).toBeInTheDocument();
  });

  it('Sections and Blueprint are never Done with no section; with sections they are once passed', async () => {
    const { unmount } = wrap(<TestBuilderScreen live={liveBuilder({ test: withSettings({ sections: [] }) })} />);
    await toStep(/^Scoring/);
    const nav = screen.getByRole('navigation', { name: 'Build test steps' });
    expect(within(nav).getByRole('button', { name: /^Sections/ })).toHaveTextContent('Open · No sections yet');
    expect(within(nav).getByRole('button', { name: /^Blueprint/ })).toHaveTextContent('Open · Add sections first');
    unmount();
    wrap(<TestBuilderScreen live={liveBuilder({ test: { ...withSettings(), sections: BUILDER_WAITING.sections } })} />);
    await toStep(/^Scoring/);
    expect(within(screen.getByRole('navigation', { name: 'Build test steps' })).getByRole('button', { name: /^Sections/ })).toHaveTextContent('Done');
  });
});
