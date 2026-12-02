import type { Meta, StoryObj } from '@storybook/react-vite';
import { TimesheetFilesCard, type LiveSheetFiles } from './ops';
import { SHEET_FILES } from './timesheet-files-samples';

// Tier 3 item 94: files on a timesheet week (on My timesheet, under the week's activity).
const meta: Meta = { title: 'Screens/Time/Tier 3 · Timesheet files', parameters: { layout: 'padded' } };
export default meta;
type S = StoryObj;

const live: LiveSheetFiles = { onAdd: async () => ({ files: SHEET_FILES }), onRemove: async () => ({ files: SHEET_FILES.slice(1) }), onOpen: async () => undefined };

export const WithFiles: S = { name: 'Files · a draft week with two files', render: () => <TimesheetFilesCard sheetId="s1" files={SHEET_FILES} editable live={live} /> };
export const NoFiles: S = { name: 'Files · none yet', render: () => <TimesheetFilesCard sheetId="s1" files={[]} editable live={live} /> };
export const NotSaved: S = { name: 'Files · week not saved yet', render: () => <TimesheetFilesCard sheetId={null} files={[]} editable live={live} /> };
export const Approved: S = { name: 'Files · an approved week (read only)', render: () => <TimesheetFilesCard sheetId="s1" files={SHEET_FILES} editable={false} live={live} /> };
