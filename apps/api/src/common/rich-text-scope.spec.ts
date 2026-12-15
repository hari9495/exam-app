import { formatOnly, plainOf, prepareRichText, richField } from './rich-text-scope';
import type { CompanyContext, Tx } from '../org-structure/org-structure.service';

// Answer 3328: on save a mention resolves only for someone in the writer's people-picker scope, and a file only when it
// is this company's (and the record's); everything else never resolves.
describe('prepareRichText', () => {
  const ORG = 'aaaaaaaa-0000-4000-8000-000000000001';
  const IN = '0b6f5c1e-2d3a-4b5c-8d9e-0f1a2b3c4d5e';
  const OTHER_CO = '3e9c8f4b-5a6d-4e8f-b012-3c4d5e6f7081';
  const NO_LOGIN = '4fad905c-6b7e-4f90-8123-4d5e6f708192';
  const FILE = '1c7a6d2f-3e4b-4c6d-9e0f-1a2b3c4d5e6f';
  const FOREIGN_FILE = '5abe016d-7c8f-4a01-9234-5e6f708192a3';
  const WRITER = '6bcf127e-8d90-4b12-a345-6f708192a3b4';
  const c = { organizationId: ORG, userId: WRITER } as CompanyContext;
  const url = (id: string) => `/api/v1/cases/9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b/files/${id}`;
  const m = (id: string, name: string) => `<span data-type="mention" data-id="${id}" data-label="${name}">@${name}</span>`;

  type F = string | { id: string; area: string; uploadedBy: string | null };
  function tx(people: { id: string; user_id: string | null }[], files: F[], users: string[] = []) {
    const $queryRaw = jest.fn().mockResolvedValue(people);
    const findMany = jest.fn().mockResolvedValue(files.map((f) => (typeof f === 'string' ? { id: f, area: 'cases', uploadedBy: null } : f)));
    const userFind = jest.fn().mockResolvedValue(users.map((id) => ({ id })));
    return { t: { $queryRaw, file: { findMany }, user: { findMany: userFind } } as unknown as Tx, $queryRaw, findMany, userFind };
  }

  it('mentions hiring teammates by login when asked, and only active logins of this company', async () => {
    const { t, userFind, $queryRaw } = tx([], [], [IN]);
    const out = await prepareRichText(t, c, `<p>${m(IN, 'Divya')} ${m(OTHER_CO, 'Gone')}</p>`, { mentions: 'teammates' });
    expect(out.mentionedUserIds).toEqual([IN]);
    expect(out.html).toBe(`<p><span data-type="mention" data-id="${IN}" data-label="Divya" class="yx-mention">@Divya</span> @Gone</p>`);
    expect(userFind).toHaveBeenCalledWith({ where: { organizationId: ORG, id: { in: [IN, OTHER_CO] }, status: 'active' }, select: { id: true } });
    expect($queryRaw).not.toHaveBeenCalled();
  });

  it('resolves no one where the text is shown outside the company', async () => {
    const { t, userFind, $queryRaw } = tx([{ id: IN, user_id: 'u-1' }], [], [IN]);
    const out = await prepareRichText(t, c, `<p>${m(IN, 'Divya')}</p>`, { mentions: 'none', recordFileIds: [] });
    expect(out).toEqual({ html: '<p>@Divya</p>', text: '@Divya', mentionedUserIds: [] });
    expect(userFind).not.toHaveBeenCalled();
    expect($queryRaw).not.toHaveBeenCalled();
  });

  it('keeps people and files in scope and returns the logins to notify', async () => {
    const { t, findMany } = tx([{ id: IN, user_id: 'u-1' }, { id: NO_LOGIN, user_id: null }], [FILE]);
    const out = await prepareRichText(t, c, `<p>${m(IN, 'Divya')} ${m(NO_LOGIN, 'Ravi')}<script>x</script></p><p><img src="${url(FILE)}" data-file-id="${FILE}" alt="Plan"></p>`, { recordFileIds: [FILE] });
    expect(out.html).toBe(`<p><span data-type="mention" data-id="${IN}" data-label="Divya" class="yx-mention">@Divya</span> <span data-type="mention" data-id="${NO_LOGIN}" data-label="Ravi" class="yx-mention">@Ravi</span></p><p><img src="${url(FILE)}" data-file-id="${FILE}" alt="Plan" /></p>`);
    expect(out.text).toBe('@Divya @Ravi\n[Image: Plan]');
    expect(out.mentionedUserIds).toEqual(['u-1']);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: ORG, id: { in: [FILE] }, scanStatus: { in: ['clean', 'pending'] } } }));
  });

  it("keeps the writer's own new text-box upload, but not someone else's or another area's file", async () => {
    const chip = (id: string) => `<a data-type="file" data-file-id="${id}" data-name="x.pdf" href="${url(id)}">x.pdf</a>`;
    const html = `<p>${chip(FILE)}${chip(FOREIGN_FILE)}${chip(NO_LOGIN)}</p>`;
    const { t } = tx([], [{ id: FILE, area: 'rich-text', uploadedBy: WRITER }, { id: FOREIGN_FILE, area: 'rich-text', uploadedBy: IN }, { id: NO_LOGIN, area: 'documents', uploadedBy: WRITER }]);
    const out = await prepareRichText(t, c, html);
    expect(out.html).toContain(`data-file-id="${FILE}"`);
    expect(out.html).not.toContain(FOREIGN_FILE);
    expect(out.html).not.toContain(`data-file-id="${NO_LOGIN}"`);
  });

  it('takes no files at all where the text is public', async () => {
    const { t, findMany } = tx([], [{ id: FILE, area: 'rich-text', uploadedBy: WRITER }]);
    const out = await prepareRichText(t, c, `<p>a</p><p><img src="${url(FILE)}" data-file-id="${FILE}"></p>`, { noFiles: true, mentions: 'none' });
    expect(out.html).toBe('<p>a</p><p></p>');
    expect(findMany).not.toHaveBeenCalled();
  });

  it('never resolves a person or file of another company: the mention becomes text, the file goes', async () => {
    const { t } = tx([], []);
    const out = await prepareRichText(t, c, `<p>${m(OTHER_CO, 'Stranger')}</p><p><img src="${url(FOREIGN_FILE)}" data-file-id="${FOREIGN_FILE}"><a data-type="file" data-file-id="${FOREIGN_FILE}" data-name="pay.xlsx" href="${url(FOREIGN_FILE)}">pay.xlsx</a></p>`);
    expect(out.html).toBe('<p>@Stranger</p><p></p>');
    expect(out.mentionedUserIds).toEqual([]);
  });

  it("drops a file of this company that is not on the record", async () => {
    const { t } = tx([], [FILE]);
    const html = `<p><a data-type="file" data-file-id="${FILE}" data-name="x.pdf" href="${url(FILE)}">x.pdf</a></p>`;
    expect((await prepareRichText(t, c, html, { recordFileIds: [FOREIGN_FILE] })).html).toBe('<p></p>');
    expect((await prepareRichText(t, c, html, { recordFileIds: [FILE.toUpperCase()] })).html).toContain('class="yx-file-chip"');
  });

  it('asks nothing of the database when there is nothing to check', async () => {
    const { t, $queryRaw, findMany } = tx([], []);
    expect(await prepareRichText(t, c, '<p>Plain <b>text</b></p>')).toEqual({ html: '<p>Plain <b>text</b></p>', text: 'Plain text', mentionedUserIds: [] });
    expect($queryRaw).not.toHaveBeenCalled();
    expect(findMany).not.toHaveBeenCalled();
  });
});

// Answer 3328, performance: one field on save (richField: mentions and files, as goals) and confidential text that takes
// formatting only (formatOnly: reviews, PIPs, feedback, 1:1 notes).
describe('richField and formatOnly', () => {
  const ORG = 'aaaaaaaa-0000-4000-8000-000000000001';
  const EMP = '0b6f5c1e-2d3a-4b5c-8d9e-0f1a2b3c4d5e';
  const FILE = '1c7a6d2f-3e4b-4c6d-9e0f-1a2b3c4d5e6f';
  const c = { organizationId: ORG, userId: '6bcf127e-8d90-4b12-a345-6f708192a3b4' } as CompanyContext;
  const m = `<span data-type="mention" data-id="${EMP}" data-label="Divya">@Divya</span>`;
  const img = `<img src="/api/v1/performance/goals/x/files/${FILE}" data-file-id="${FILE}" alt="Plan">`;
  const tx = (files: string[] = []) =>
    ({ $queryRaw: jest.fn().mockResolvedValue([{ id: EMP, user_id: 'u-divya' }]), file: { findMany: jest.fn().mockResolvedValue(files.map((id) => ({ id, area: 'performance', uploadedBy: null }))) }, user: { findMany: jest.fn() } }) as unknown as Tx;

  it('leaves a field alone when it is not sent, and clears it when it is empty', async () => {
    expect(await richField(tx(), c, undefined, { max: 10, label: 'the details' })).toBeUndefined();
    expect(await richField(tx(), c, '  ', { max: 10, label: 'the details' })).toEqual({ html: null, text: '', mentionedUserIds: [] });
    expect(await richField(tx(), c, '<p></p>', { max: 10, label: 'the details' })).toEqual({ html: null, text: '', mentionedUserIds: [] });
  });

  it('keeps older plain text as it was, and checks its length', async () => {
    expect(await richField(tx(), c, 'Ship < v2 & more', { max: 20, label: 'the details' })).toEqual({ html: 'Ship < v2 & more', text: 'Ship < v2 & more', mentionedUserIds: [] });
    await expect(richField(tx(), c, 'x'.repeat(21), { max: 20, label: 'the details' })).rejects.toThrow('Keep the details to 20 characters.');
  });

  it('cleans HTML, tells the mentioned colleague and keeps a file already in the record', async () => {
    const out = await richField(tx([FILE]), c, `<p>${m} see</p><p>${img}</p><script>x</script>`, { max: 100, label: 'the details', old: [`<p>${img}</p>`] });
    expect(out!.mentionedUserIds).toEqual(['u-divya']);
    expect(out!.html).toContain('class="yx-mention"');
    expect(out!.html).toContain(`data-file-id="${FILE}"`);
    expect(out!.html).not.toContain('script');
  });

  it('counts the words, not the tags, against the limit', async () => {
    expect((await richField(tx(), c, `<p><strong>${'a'.repeat(20)}</strong></p>`, { max: 20, label: 'the note' }))!.text).toHaveLength(20);
    await expect(richField(tx(), c, `<p>${'a'.repeat(21)}</p>`, { max: 20, label: 'the note' })).rejects.toThrow('Keep the note to 20 characters.');
  });

  it('takes formatting only: a mention becomes text, a picture or file goes', () => {
    const out = formatOnly(`<p><strong>Good</strong> ${m}</p><p>${img}</p>`, { max: 100, label: 'the summary' })!;
    expect(out.html).toBe('<p><strong>Good</strong> @Divya</p><p></p>');
    expect(out.text).toBe('Good @Divya');
  });

  it('formatOnly: empty is null, undefined stays undefined, limits use the words', () => {
    expect(formatOnly(undefined, { max: 5, label: 'x' })).toBeUndefined();
    expect(formatOnly('<p> </p>', { max: 5, label: 'x' })).toEqual({ html: null, text: '' });
    expect(formatOnly(null, { max: 5, label: 'x' })).toEqual({ html: null, text: '' });
    expect(() => formatOnly('<p>abcdef</p>', { max: 5, label: 'the comment' })).toThrow('Keep the comment to 5 characters.');
    expect(() => formatOnly('<p><em>ab</em></p>', { max: 5, min: 3, label: 'the note' })).toThrow('Write the note in at least 3 characters.');
    expect(formatOnly('plain < text', { max: 50, label: 'x' })).toEqual({ html: 'plain < text', text: 'plain < text' });
  });

  it('plainOf gives the words of rich text and leaves plain text alone', () => {
    expect(plainOf('<p>One</p><p>Two &amp; three</p>')).toBe(htmlWords('One', 'Two & three'));
    expect(plainOf('a < b')).toBe('a < b');
    expect(plainOf(null)).toBeNull();
  });
});

function htmlWords(...lines: string[]) {
  return lines.join('\n');
}
