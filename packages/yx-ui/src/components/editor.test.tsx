import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Editor } from '@tiptap/react';
import { RichTextEditor, textAsHtml } from './editor';

// Answers 3328-3331: the editor's document tools. Positive and negative cases for each tool.
const BASE = 'https://api.yukthix.test';
const FILE = '1c7a6d2f-3e4b-4c6d-9e0f-1a2b3c4d5e6f';
const path = (id = FILE) => `/api/v1/cases/9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b/files/${id}`;
const PEOPLE = [
  { id: '0b6f5c1e-2d3a-4b5c-8d9e-0f1a2b3c4d5e', name: 'Divya Rao', role: 'HR Manager', department: 'People' },
  { id: '3e9c8f4b-5a6d-4e8f-b012-3c4d5e6f7081', name: 'Ravi Kumar', role: 'Engineer', department: 'Plant' },
];

async function box(name = 'Text') {
  const el = await screen.findByRole('textbox', { name });
  return { el, editor: (el as unknown as { editor: Editor }).editor };
}
const file = (name: string, type: string, size = 2048) => new File([new Uint8Array(size)], name, { type });
const html = (onChange: ReturnType<typeof vi.fn>) => String(onChange.mock.lastCall?.[0] ?? '');

describe('RichTextEditor: tables', () => {
  it('inserts a table, adds a row, merges and splits cells', async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(<RichTextEditor aria-label="Text" defaultValue="<p>Plan</p>" onChange={onChange} mergeFields={[]} />);
    const { editor } = await box();
    await u.click(screen.getByRole('button', { name: 'Table' }));
    // Outside a table the only action is to insert one.
    expect(within(await screen.findByRole('group', { name: 'Table' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Insert table']);
    await u.click(screen.getByRole('button', { name: 'Insert table' }));
    await waitFor(() => expect(html(onChange)).toMatch(/<table[^>]*>.*<th[^>]*>.*<\/table>/));
    expect(html(onChange).match(/<tr>/g)).toHaveLength(3);

    await u.click(screen.getByRole('button', { name: 'Table' }));
    // One cell under the cursor: nothing to merge yet.
    expect(screen.queryByRole('button', { name: 'Merge cells' })).toBeNull();
    await u.click(await screen.findByRole('button', { name: 'Add row below' }));
    await waitFor(() => expect(html(onChange).match(/<tr>/g)).toHaveLength(4));

    // Select the first two header cells, as a drag across them does.
    const cells: number[] = [];
    editor.state.doc.descendants((n, pos) => {
      if (n.type.name === 'tableHeader') cells.push(pos);
    });
    act(() => {
      editor.commands.setCellSelection({ anchorCell: cells[0], headCell: cells[1] });
    });
    await u.click(screen.getByRole('button', { name: 'Table' }));
    await u.click(await screen.findByRole('button', { name: 'Merge cells' }));
    await waitFor(() => expect(html(onChange)).toContain('colspan="2"'));
    await u.click(screen.getByRole('button', { name: 'Table' }));
    await u.click(await screen.findByRole('button', { name: 'Split cell' }));
    await waitFor(() => expect(html(onChange)).not.toContain('colspan="2"'));
    // Cells carry no widths or styles (the table's own min-width style is dropped by the server cleaner).
    expect(html(onChange)).not.toMatch(/<t[dh][^>]*style=|colwidth/);
  });
});

describe('RichTextEditor: alignment and fonts', () => {
  it('aligns with a fixed class and sets a font from the fixed list', async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(<RichTextEditor aria-label="Text" defaultValue="<p>नमस्ते team</p>" onChange={onChange} mergeFields={[]} />);
    await u.click((await box()).el);
    await u.keyboard('{Control>}a{/Control}');
    await u.click(screen.getByRole('button', { name: 'Alignment' }));
    await u.click(await screen.findByRole('radio', { name: 'Centre' }));
    await waitFor(() => expect(html(onChange)).toContain('<p class="yx-align-center">'));
    // The alignment menu must be gone before the font menu opens (it flaked on a loaded CI runner, 17 Dec 2026).
    await waitFor(() => expect(screen.queryByRole('radio', { name: 'Centre' })).toBeNull());
    await u.click(screen.getByRole('button', { name: 'Font' }));
    await u.click(await screen.findByRole('radio', { name: 'Noto Sans' }, { timeout: 5000 }));
    await waitFor(() => expect(html(onChange)).toContain('<span class="yx-font-noto">नमस्ते team</span>'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Font' })).toHaveAttribute('aria-pressed', 'true'));
    await u.click(screen.getByRole('button', { name: 'Font' }));
    await u.click(await screen.findByRole('radio', { name: 'Default' }));
    await waitFor(() => expect(html(onChange)).not.toContain('yx-font-'));
    expect(html(onChange)).not.toMatch(/style=/);
  });

  it('never keeps an inline alignment, a free font name or a class outside the lists', async () => {
    render(<RichTextEditor aria-label="Text" mergeFields={[]} defaultValue={`<p style="text-align:center" class="yx-align-justify">a</p><p><span style="font-family: 'Comic Sans MS'" class="yx-font-comic">b</span></p>`} />);
    const out = (await box()).editor.getHTML();
    expect(out).not.toMatch(/text-align|Comic|yx-align-justify|yx-font-comic/);
    expect(out).toContain('<p>a</p>');
  });
});

describe('RichTextEditor: emoji', () => {
  it('inserts an emoji from the picker as plain text', async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(<RichTextEditor aria-label="Text" defaultValue="<p>Well done</p>" onChange={onChange} mergeFields={[]} />);
    await box();
    await u.click(screen.getByRole('button', { name: 'Emoji' }));
    await u.click(await screen.findByRole('button', { name: 'Thumbs up' }));
    await waitFor(() => expect(html(onChange)).toContain('👍'));
    expect(html(onChange)).not.toMatch(/<img|data-type="emoji"/);
  });
});

describe('RichTextEditor: @mention', () => {
  it('offers only the people given, and inserts the chosen person with their id', async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(<RichTextEditor aria-label="Text" defaultValue="<p>Please check</p>" onChange={onChange} mergeFields={[]} people={PEOPLE} />);
    const { editor } = await box();
    await u.click(screen.getByRole('button', { name: 'Mention someone' }));
    const list = await screen.findByRole('listbox', { name: 'People to mention' });
    expect(within(list).getAllByRole('option')).toHaveLength(2);
    act(() => {
      editor.commands.insertContent('div');
    });
    await waitFor(() => expect(within(screen.getByRole('listbox')).getAllByRole('option')).toHaveLength(1));
    await u.click(within(screen.getByRole('listbox')).getByRole('option', { name: /Divya Rao/ }));
    await waitFor(() => expect(html(onChange)).toContain(`<span class="yx-mention" data-type="mention" data-id="${PEOPLE[0].id}" data-label="Divya Rao"`));
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('asks the server as the person types when people is a search; a failed search shows no one', async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    const far = { id: '7f3c2a10-0000-4000-8000-000000000301', name: 'Zubin Irani', role: 'Driver' };
    const search = vi.fn(async (q: string) => (q.toLowerCase().startsWith('zu') ? [far] : q === 'boom' ? Promise.reject(new Error('down')) : []));
    render(<RichTextEditor aria-label="Text" defaultValue="<p>x</p>" onChange={onChange} mergeFields={[]} people={search} />);
    const { editor } = await box();
    await u.click(screen.getByRole('button', { name: 'Mention someone' }));
    act(() => {
      editor.commands.insertContent('zu');
    });
    await u.click(await screen.findByRole('option', { name: /Zubin Irani/ }));
    expect(search).toHaveBeenCalledWith('zu');
    await waitFor(() => expect(html(onChange)).toContain(`data-id="${far.id}"`));
    act(() => {
      editor.commands.insertContent(' @boom');
    });
    expect(await screen.findByText('No one in your list matches “boom”.')).toBeInTheDocument();
  });

  it('finds no one outside the list, and has no @mention when no people are given', async () => {
    const u = userEvent.setup();
    const { unmount } = render(<RichTextEditor aria-label="Text" defaultValue="<p>x</p>" mergeFields={[]} people={PEOPLE} />);
    const { editor } = await box();
    await u.click(screen.getByRole('button', { name: 'Mention someone' }));
    act(() => {
      editor.commands.insertContent('stranger');
    });
    expect(await screen.findByText('No one in your list matches “stranger”.')).toBeInTheDocument();
    unmount();
    render(<RichTextEditor aria-label="Text" defaultValue="<p>x</p>" mergeFields={[]} />);
    const second = await box();
    expect(screen.queryByRole('button', { name: 'Mention someone' })).toBeNull();
    act(() => {
      second.editor.commands.insertContent(' @Div');
    });
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});

describe('RichTextEditor: pictures and files', () => {
  const ok = (id = FILE) => vi.fn(() => Promise.resolve({ id, url: `${BASE}${path(id)}` }));
  const paste = (el: HTMLElement, files: File[]) =>
    fireEvent.paste(el, { clipboardData: { files, items: files.map((f) => ({ kind: 'file', type: f.type, getAsFile: () => f })), types: ['Files'], getData: () => '' } });

  it('uploads a pasted picture, says it is being checked, and shows it only once stored and scanned', async () => {
    let finish: (v: { id: string; url: string }) => void = () => undefined;
    const upload = vi.fn(() => new Promise<{ id: string; url: string }>((r) => (finish = r)));
    const onChange = vi.fn();
    render(<RichTextEditor aria-label="Text" defaultValue="<p>Site</p>" onChange={onChange} mergeFields={[]} upload={upload} fileUrl={(p) => `${BASE}${p}`} />);
    paste((await box()).el, [file('plan.png', 'image/png')]);
    expect(await screen.findByText('Uploading plan.png and checking it for viruses')).toBeInTheDocument();
    expect(html(onChange)).not.toContain('<img');
    await act(async () => finish({ id: FILE, url: `${BASE}${path()}` }));
    await waitFor(() => expect(html(onChange)).toContain(`<img src="${path()}" data-file-id="${FILE}" alt="plan.png">`));
    // On screen it loads from the API origin; the saved HTML keeps the path only.
    expect(document.querySelector('.yx-editor__content img')).toHaveAttribute('src', `${BASE}${path()}`);
    expect(screen.queryByText(/checking it for viruses/)).toBeNull();
  });

  it('attaches a chosen file as a chip with its name, type and size', async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    const upload = ok();
    const { container } = render(<RichTextEditor aria-label="Text" defaultValue="<p>Signed copy:</p>" onChange={onChange} mergeFields={[]} upload={upload} fileUrl={(p) => `${BASE}${p}`} />);
    await box();
    await u.click(screen.getByRole('button', { name: 'Attach file' }));
    await u.upload(container.querySelector('input[type="file"]') as HTMLInputElement, file('Offer.pdf', 'application/pdf', 20480));
    await waitFor(() => expect(html(onChange)).toContain(`data-file-id="${FILE}" data-name="Offer.pdf" data-mime="application/pdf" data-size="20480" href="${path()}"`));
    const chip = screen.getByRole('link', { name: 'Offer.pdf · PDF · 20 KB' });
    expect(chip).toHaveClass('yx-file-chip');
    expect(chip).toHaveAttribute('href', `${BASE}${path()}`);
  });

  it.each([
    ['a type not allowed', file('run.exe', 'application/x-msdownload'), ok(), 'run.exe can\'t be added. Use PNG, JPG, GIF, WEBP or PDF.'],
    ['a file over the limit', file('big.png', 'image/png', 11 * 1024 * 1024), ok(), 'big.png is larger than 10 MB. Make it smaller and add it again.'],
    ['a file the scan rejects', file('bad.pdf', 'application/pdf'), vi.fn(() => Promise.reject(new Error('the virus scan found a threat. Use a clean copy.'))), 'bad.pdf was not added: the virus scan found a threat. Use a clean copy.'],
    ['an upload that returns a remote link', file('x.png', 'image/png'), vi.fn(() => Promise.resolve({ id: FILE, url: 'https://track.test/p.gif' })), 'x.png was not added: it did not come back as a YukthiX file.'],
  ])('refuses %s and says why', async (_n, f, upload, message) => {
    const onChange = vi.fn();
    render(<RichTextEditor aria-label="Text" defaultValue="<p>x</p>" onChange={onChange} mergeFields={[]} upload={upload} fileUrl={(p) => `${BASE}${p}`} />);
    paste((await box()).el, [f]);
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(html(onChange)).not.toMatch(/<img|yx-file-chip/);
  });

  it('takes no files where the screen has no upload', async () => {
    render(<RichTextEditor aria-label="Text" defaultValue="<p>x</p>" mergeFields={[]} />);
    expect(screen.queryByRole('button', { name: 'Attach file' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add picture' })).toBeNull();
    paste((await box()).el, [file('plan.png', 'image/png')]);
    expect(await screen.findByRole('alert')).toHaveTextContent("plan.png can't be added here.");
  });

  it('waits for a signed-in link when fileUrl answers later, and marks a picture that cannot load', async () => {
    let done: (u: string) => void = () => {};
    const later = new Promise<string>((r) => (done = r));
    const fileUrl = vi.fn((p: string) => (p.endsWith(FILE) ? later : Promise.reject(new Error('gone'))));
    const other = '5abe016d-7c8f-4a01-9234-5e6f708192a3';
    const { container } = render(<RichTextEditor aria-label="Text" mergeFields={[]} fileUrl={fileUrl} defaultValue={`<p><img src="${path()}" data-file-id="${FILE}" alt="plan"><img src="${path(other)}" data-file-id="${other}" alt="old"></p>`} />);
    await box();
    const [img, bad] = Array.from(container.querySelectorAll('img'));
    expect(img.getAttribute('src')).toBeNull();
    done('blob:yx/1');
    await waitFor(() => expect(img.getAttribute('src')).toBe('blob:yx/1'));
    await waitFor(() => expect(bad.getAttribute('aria-invalid')).toBe('true'));
    expect(bad.getAttribute('src')).toBeNull();
  });

  it('keeps only YukthiX pictures and files: remote, data: and mismatched ones are dropped, and there is no video', async () => {
    const other = '5abe016d-7c8f-4a01-9234-5e6f708192a3';
    render(
      <RichTextEditor
        aria-label="Text"
        mergeFields={[]}
        fileUrl={(p) => `${BASE}${p}`}
        defaultValue={[
          `<p>a</p><img src="https://track.test/p.gif"><img src="https://track.test/p.gif" data-file-id="${FILE}">`,
          `<img src="data:image/png;base64,iVBORw0KGgo=" data-file-id="${FILE}"><img src="${path()}" data-file-id="${other}">`,
          `<p><a data-type="file" data-file-id="${FILE}" data-name="x.pdf" href="https://evil.test/x.pdf">x.pdf</a></p>`,
          `<video src="https://v.test/a.mp4"></video><iframe src="https://www.youtube.com/embed/x"></iframe>`,
          `<p><a href="https://www.youtube.com/watch?v=x">Watch</a></p><img src="${BASE}${path()}" data-file-id="${FILE}" alt="ok">`,
        ].join('')}
      />,
    );
    const out = (await box()).editor.getHTML();
    expect(out.match(/<img/g)).toHaveLength(1);
    expect(out).toContain(`<img src="${path()}" data-file-id="${FILE}" alt="ok">`);
    expect(out).not.toMatch(/track\.test|data:|<video|<iframe|yx-file-chip|data-type="file"/);
    // A chip pointing outside YukthiX is no chip: at most a plain link (the server makes it plain text).
    expect(out).toContain('<a target="_blank" rel="noopener noreferrer nofollow" href="https://evil.test/x.pdf">x.pdf</a>');
    expect(out).toContain('<a target="_blank" rel="noopener noreferrer nofollow" href="https://www.youtube.com/watch?v=x">Watch</a>');
  });
});

describe('textAsHtml', () => {
  it('shows old plain text as paragraphs and leaves HTML alone', () => {
    expect(textAsHtml('Line 1\nLine <2>\n\nNext')).toBe('<p>Line 1<br>Line &lt;2&gt;</p><p>Next</p>');
    expect(textAsHtml('<p>Hi</p>')).toBe('<p>Hi</p>');
    expect(textAsHtml('')).toBe('');
  });
});
