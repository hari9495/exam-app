import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TimesheetFilesCard, type LiveSheetFiles } from './ops';
import { SHEET_FILES } from './timesheet-files-samples';

const liveOf = (over: Partial<LiveSheetFiles> = {}): LiveSheetFiles => ({ onAdd: vi.fn().mockResolvedValue({ files: SHEET_FILES }), onRemove: vi.fn().mockResolvedValue({ files: SHEET_FILES.slice(1) }), onOpen: vi.fn().mockResolvedValue(undefined), ...over });

describe('Tier 3 94: files on a timesheet week', () => {
  it('opens a checked file, removes one, and adds a PDF', async () => {
    const u = userEvent.setup();
    const live = liveOf();
    render(<TimesheetFilesCard sheetId="s1" files={SHEET_FILES} editable live={live} />);
    const list = screen.getByRole('list', { name: 'Files on this week' });
    expect(within(list).getByText('Being checked for viruses')).toBeInTheDocument();
    // Only the clean file opens.
    expect(within(list).getAllByRole('button', { name: 'Open' })).toHaveLength(1);
    await u.click(within(list).getByRole('button', { name: 'Open' }));
    expect(live.onOpen).toHaveBeenCalledWith('s1', SHEET_FILES[0]);
    await u.click(within(list).getAllByRole('button', { name: 'Remove' })[0]);
    expect(live.onRemove).toHaveBeenCalledWith('s1', 'f1');
    await waitFor(() => expect(screen.queryByText('client-signoff.pdf')).toBeNull());
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await u.upload(input, new File(['%PDF-1.4'], 'more.pdf', { type: 'application/pdf' }));
    await waitFor(() => expect(live.onAdd).toHaveBeenCalledWith('s1', expect.any(File)));
  });

  it('negative: a refused upload says why; an approved week cannot change; an unsaved week asks to save first', async () => {
    const u = userEvent.setup();
    const live = liveOf({ onRemove: vi.fn().mockRejectedValue(new Error('This week is approved. Its files stay.')) });
    const { unmount } = render(<TimesheetFilesCard sheetId="s1" files={SHEET_FILES} editable live={live} />);
    await u.click(screen.getAllByRole('button', { name: 'Remove' })[0]);
    expect(await screen.findByText('This week is approved. Its files stay.')).toBeInTheDocument();
    unmount();
    const r = render(<TimesheetFilesCard sheetId="s1" files={SHEET_FILES} editable={false} live={liveOf()} />);
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    expect(document.querySelector('input[type="file"]')).toBeNull();
    r.unmount();
    render(<TimesheetFilesCard sheetId={null} files={[]} editable live={liveOf()} />);
    expect(screen.getByText('Save the week to attach files, such as a client sign-off.')).toBeInTheDocument();
  });

  it('negative: five files reach the limit; no upload box', () => {
    const five = Array.from({ length: 5 }, (_, i) => ({ ...SHEET_FILES[0], id: `f${i}`, name: `p${i}.pdf` }));
    render(<TimesheetFilesCard sheetId="s1" files={five} editable live={liveOf()} />);
    expect(screen.getByText('A week takes up to 5 files. Remove one to add another.')).toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).toBeNull();
  });
});
