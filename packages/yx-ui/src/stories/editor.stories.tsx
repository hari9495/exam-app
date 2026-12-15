import '../components/editor.css';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { RichTextEditor, DEFAULT_MERGE_FIELDS, RICH_TOOLS, type EditorTool } from '../components/editor';
import { FormField } from '../components/field';
import { Button } from '../components/button';

const meta: Meta = { title: 'Builders/Rich text editor', parameters: { layout: 'padded' } };
export default meta;
type S = StoryObj;

const OFFER = `<h2>Offer of employment</h2>
<p>Dear {{employee.name}},</p>
<p>We are pleased to offer you the position of <strong>{{employee.designation}}</strong> at {{company.name}}, starting on {{employee.joining_date}}. You will report to {{manager.name}}.</p>
<h3>Compensation</h3>
<p>Your annual cost to company is <span style="color: #2F5496">{{employee.ctc}}</span>, paid monthly. The break-up is attached as <mark data-color="#FFFF00" style="background-color: #FFFF00; color: inherit">Annexure A</mark>. <s>Joining bonus</s> <em>Not offered for this role.</em></p>
<blockquote><p>{{#probation}}You will be on probation for six months.{{/probation}}</p></blockquote>
<ul><li><p>Probation: 6 months from your joining date</p></li><li><p>Notice period: 60 days after confirmation</p></li><li><p>Work location: Hosur plant, Tamil Nadu</p></li></ul>
<p>Please sign and return this letter by 10 Oct 2026. Read our <a href="https://careers.example.in/policies">employee policies</a> before you join.</p>
<p>Regards,<br>Lakshmi Venkatesan<br>Head of People, Ashoka Precision Components Pvt Ltd</p>`;

const FIELDS = [
  ...DEFAULT_MERGE_FIELDS,
  { value: 'employee.employee_code', label: 'Employee ID' },
  { value: 'employee.work_location', label: 'Work location' },
];

function OfferDemo({ readOnly, error, initial = OFFER, disabled, hide, width = 760 }: { readOnly?: boolean; error?: string; initial?: string; disabled?: boolean; hide?: EditorTool[]; width?: number }) {
  const [html, setHtml] = useState(initial);
  return (
    <div style={{ maxWidth: width }}>
      <FormField label="Offer letter body" required helper="Merge fields are filled in for each candidate when the letter is generated." error={error}>
        <RichTextEditor value={html} onChange={setHtml} mergeFields={FIELDS} readOnly={readOnly} disabled={disabled} hide={hide} placeholder="Write the letter. Use Insert field for names and dates." />
      </FormField>
    </div>
  );
}

export const OfferLetter: S = { name: 'Offer letter with merge fields', render: () => <OfferDemo /> };
export const Letter: S = { name: 'Letter (Code hidden)', render: () => <OfferDemo hide={['code']} /> };
export const Narrow: S = { name: 'Narrow: buttons move into More formatting', render: () => <OfferDemo width={420} /> };
export const ReadOnly: S = { name: 'Read-only', render: () => <OfferDemo readOnly /> };
export const WithError: S = { name: 'Error', render: () => <OfferDemo initial="" error="Enter the letter body. Candidates can't sign an empty letter." /> };
export const Empty: S = { name: 'Empty with placeholder', render: () => <OfferDemo initial="" /> };
export const Disabled: S = { name: 'Disabled', render: () => <OfferDemo disabled /> };
export const WithoutMergeFields: S = {
  name: 'Message without merge fields',
  render: () => {
    const [html, setHtml] = useState('<p>Hi team, the Diwali holiday list for 2026 is now in the app.</p>');
    return (
      <div style={{ maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <FormField label="Announcement">
          <RichTextEditor value={html} onChange={setHtml} mergeFields={[]} />
        </FormField>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button>Cancel</Button>
          <Button variant="primary">Post announcement</Button>
        </div>
      </div>
    );
  },
};
export const ToolbarFocus: S = {
  name: 'Toolbar button focus',
  parameters: { pseudo: { focusVisible: ['.yx-editor__tools .yx-button:first-child'] } },
  render: () => <OfferDemo />,
};
export const Mobile: S = {
  name: 'Mobile',
  globals: { viewport: { value: 'mobile2', isRotated: false } },
  render: () => <OfferDemo />,
};

/* ---- Answers 3328-3331: the document tools, one story each. ---- */

const TEAM = [
  { id: '0b6f5c1e-2d3a-4b5c-8d9e-0f1a2b3c4d5e', name: 'Divya Rao', role: 'HR Manager', department: 'People' },
  { id: '3e9c8f4b-5a6d-4e8f-b012-3c4d5e6f7081', name: 'Ravi Kumar', role: 'Shift Engineer', department: 'Hosur plant' },
  { id: '4fad905c-6b7e-4f90-8123-4d5e6f708192', name: 'Meera Iyer', role: 'Payroll Lead', department: 'Finance' },
];
const PLAN_ID = '1c7a6d2f-3e4b-4c6d-9e0f-1a2b3c4d5e6f';
const CHIP_ID = '5abe016d-7c8f-4a01-9234-5e6f708192a3';
const FILE_PATH = (id: string) => `/api/v1/cases/9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b/files/${id}`;
// A small picture stands in for the YukthiX file route here.
const PICTURE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="360" height="120"><rect width="360" height="120" fill="#E8F1FB"/><text x="20" y="66" font-family="sans-serif" font-size="18" fill="#2F5496">Canteen floor plan (scanned clean)</text></svg>');

/** The screen's upload: waits, then "stores and scans" and gives back the YukthiX link. */
function fakeUpload(ms = 1200, fail?: string) {
  let n = 0;
  return (f: File) =>
    new Promise<{ id: string; url: string }>((resolve, reject) =>
      setTimeout(() => {
        if (fail) return reject(new Error(fail));
        n += 1;
        const id = `${PLAN_ID.slice(0, -2)}${String(n).padStart(2, '0')}`;
        resolve({ id, url: FILE_PATH(id) });
        void f;
      }, ms),
    );
}
// Storybook has no API: every saved file path shows the sample picture.
const storyFileUrl = () => PICTURE;

function Tool({ label, initial, people, upload, help, width = 760 }: { label: string; initial: string; people?: typeof TEAM; upload?: (f: File) => Promise<{ id: string; url: string }>; help?: string; width?: number }) {
  const [html, setHtml] = useState(initial);
  return (
    <div style={{ maxWidth: width }}>
      <FormField label={label} helper={help}>
        <RichTextEditor value={html} onChange={setHtml} mergeFields={[]} people={people} upload={upload} fileUrl={storyFileUrl} />
      </FormField>
    </div>
  );
}

const TABLE = `<p>Shift rota for the week of 12 Oct:</p><table><tbody><tr><th colspan="1" rowspan="1"><p>Shift</p></th><th colspan="1" rowspan="1"><p>Mon to Wed</p></th><th colspan="1" rowspan="1"><p>Thu to Sat</p></th></tr><tr><td colspan="1" rowspan="1"><p>Morning</p></td><td colspan="2" rowspan="1"><p>Ravi Kumar (merged across the week)</p></td></tr><tr><td colspan="1" rowspan="1"><p>Night</p></td><td colspan="1" rowspan="1"><p>Meera Iyer</p></td><td colspan="1" rowspan="1"><p>Arjun Nair</p></td></tr></tbody></table>`;
export const Tables: S = { name: 'Tool: table (rows, columns, merge and split)', render: () => <Tool label="Job description" initial={TABLE} help="Click in the table, then Table for rows, columns, merge and split." /> };
/** Answer 3331 (3): with two or more cells selected (a drag across them), the Table menu offers Merge cells. */
export const TablesMergeCells: S = {
  name: 'Tool: table, two cells selected (Merge cells shown)',
  render: () => <Tool label="Job description" initial={TABLE} help="Two cells of the last row are selected; Table offers Merge cells." />,
  play: async ({ canvasElement }) => {
    type Ed = { state: { doc: { descendants: (f: (n: { type: { name: string } }, pos: number) => void) => void } }; commands: { setCellSelection: (s: { anchorCell: number; headCell: number }) => boolean } };
    let editor: Ed | undefined;
    for (let i = 0; i < 50 && !editor; i++) {
      editor = (canvasElement.querySelector('.ProseMirror') as unknown as { editor?: Ed } | null)?.editor;
      if (!editor) await new Promise((r) => setTimeout(r, 100));
    }
    if (!editor) return;
    const cells: number[] = [];
    editor.state.doc.descendants((n, pos) => {
      if (n.type.name === 'tableCell') cells.push(pos);
    });
    editor.commands.setCellSelection({ anchorCell: cells.at(-2)!, headCell: cells.at(-1)! });
    (canvasElement.querySelector('button[aria-label="Table"]') as HTMLButtonElement | null)?.click();
  },
};
export const Alignment: S = {
  name: 'Tool: alignment',
  render: () => <Tool label="Policy text" initial={'<h3 class="yx-align-center">Canteen hygiene policy</h3><p class="yx-align-left">Left: hairnets and gloves at the serving counter.</p><p class="yx-align-center">Centre: effective 1 October 2026</p><p class="yx-align-right">Right: Head of People</p>'} />,
};
export const Fonts: S = {
  name: 'Tool: font (fixed list)',
  render: () => (
    <Tool
      label="Letter text"
      initial={'<p>Default font for most text.</p><p><span class="yx-font-noto">Noto Sans: नमस्ते, आपका स्वागत है (Indian scripts)</span></p><p><span class="yx-font-serif">Serif: for formal notices</span></p><p><span class="yx-font-mono">Monospace: EMP-00421</span></p><p><span class="yx-font-arial">Arial</span> · <span class="yx-font-georgia">Georgia</span> · <span class="yx-font-verdana">Verdana</span></p>'}
    />
  ),
};
export const Emoji: S = { name: 'Tool: emoji', render: () => <Tool label="Kudos note" initial="<p>Great work on the Diwali shutdown plan 🎉🙏</p>" help="Emoji picker in the toolbar; the emoji is saved as plain text." /> };
export const Mentions: S = {
  name: 'Tool: @mention (people in scope only)',
  render: () => (
    <Tool
      label="Case note"
      people={TEAM}
      initial={`<p>Spoke to the employee today. <span class="yx-mention" data-type="mention" data-id="${TEAM[0].id}" data-label="Divya Rao">@Divya Rao</span> please review before Friday.</p><p>Type @ to mention someone.</p>`}
      help="Only people this screen's people picker offers can be mentioned; each gets a notice with a link."
    />
  ),
};
export const Pictures: S = {
  name: 'Tool: pasted or dropped picture (uploaded and scanned)',
  render: () => (
    <Tool
      label="Interview notes"
      upload={fakeUpload()}
      initial={`<p>Whiteboard from the design round:</p><img src="${FILE_PATH(PLAN_ID)}" data-file-id="${PLAN_ID}" alt="Canteen floor plan">`}
      help="Paste or drop a picture: it shows only after it is stored and virus-scanned. Pictures from other websites are never kept."
    />
  ),
};
export const FileChips: S = {
  name: 'Tool: file chip',
  render: () => (
    <Tool
      label="Exit interview answers"
      upload={fakeUpload()}
      initial={`<p>Handover note attached: <a data-type="file" class="yx-file-chip" data-file-id="${CHIP_ID}" data-name="Handover checklist.pdf" data-mime="application/pdf" data-size="184320" href="${FILE_PATH(CHIP_ID)}">Handover checklist.pdf</a></p>`}
      help="Attach file adds a chip; it opens with the same access rules as this record."
    />
  ),
};
function Uploading() {
  const [html, setHtml] = useState('<p>Signed copy:</p>');
  return (
    <div style={{ maxWidth: 760 }}>
      <FormField label="Case note">
        <RichTextEditor value={html} onChange={setHtml} mergeFields={[]} upload={() => new Promise(() => undefined)} fileUrl={storyFileUrl} />
      </FormField>
      <p style={{ marginTop: 8 }}>Paste or drop a file to see "Uploading … and checking it for viruses" under the text.</p>
    </div>
  );
}
export const UploadInProgress: S = { name: 'Tool: upload in progress', render: () => <Uploading /> };
export const UploadRefused: S = {
  name: 'Tool: upload refused (type, size, scan)',
  render: () => <Tool label="Case note" initial="<p>Paste a .exe, a picture over 10 MB, or any file: this upload always fails its scan.</p>" upload={fakeUpload(300, 'the virus scan found a threat. Use a clean copy.')} />,
};
export const NoVideo: S = {
  name: 'No video: a video link stays a plain link',
  render: () => <Tool label="Course description" initial={'<p>Watch the induction video: <a href="https://www.youtube.com/watch?v=dQw4w9WgXcQ">Induction (YouTube)</a></p><video src="https://v.test/a.mp4"></video><iframe src="https://www.youtube.com/embed/x"></iframe>'} />,
};
export const OldPlainText: S = { name: 'Old plain text shown as paragraphs', render: () => <Tool label="Goal" initial={'Reduce scrap on line 3 by 10%.\nReview monthly with the plant head.\n\nOwner: Ravi Kumar'} /> };
export const AllToolsReadOnly: S = {
  name: 'Read-only with tables, mentions, pictures and files',
  render: () => (
    <div style={{ maxWidth: 760 }}>
      <FormField label="Performance improvement plan">
        <RichTextEditor
          readOnly
          mergeFields={[]}
          fileUrl={storyFileUrl}
          defaultValue={`<p class="yx-align-center"><span class="yx-font-serif">Performance improvement plan</span></p><p>Agreed with <span class="yx-mention" data-type="mention" data-id="${TEAM[0].id}" data-label="Divya Rao">@Divya Rao</span> on 2 Nov.</p>${TABLE}<p>Evidence: <a data-type="file" class="yx-file-chip" data-file-id="${CHIP_ID}" data-name="Scrap report Oct.pdf" data-mime="application/pdf" data-size="98304" href="${FILE_PATH(CHIP_ID)}">Scrap report Oct.pdf</a> 👍</p>`}
        />
      </FormField>
    </div>
  ),
};
export const LetterHidesRichTools: S = { name: 'Letter: document tools hidden (Word and PDF)', render: () => <OfferDemo hide={['code', ...RICH_TOOLS]} /> };
