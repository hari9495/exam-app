import { prepareRichText } from './rich-text-scope';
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
  const c = { organizationId: ORG } as CompanyContext;
  const url = (id: string) => `/api/v1/cases/9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b/files/${id}`;
  const m = (id: string, name: string) => `<span data-type="mention" data-id="${id}" data-label="${name}">@${name}</span>`;

  function tx(people: { id: string; user_id: string | null }[], files: string[]) {
    const $queryRaw = jest.fn().mockResolvedValue(people);
    const findMany = jest.fn().mockResolvedValue(files.map((id) => ({ id })));
    return { t: { $queryRaw, file: { findMany } } as unknown as Tx, $queryRaw, findMany };
  }

  it('keeps people and files in scope and returns the logins to notify', async () => {
    const { t, findMany } = tx([{ id: IN, user_id: 'u-1' }, { id: NO_LOGIN, user_id: null }], [FILE]);
    const out = await prepareRichText(t, c, `<p>${m(IN, 'Divya')} ${m(NO_LOGIN, 'Ravi')}<script>x</script></p><p><img src="${url(FILE)}" data-file-id="${FILE}" alt="Plan"></p>`);
    expect(out.html).toBe(`<p><span data-type="mention" data-id="${IN}" data-label="Divya" class="yx-mention">@Divya</span> <span data-type="mention" data-id="${NO_LOGIN}" data-label="Ravi" class="yx-mention">@Ravi</span></p><p><img src="${url(FILE)}" data-file-id="${FILE}" alt="Plan" /></p>`);
    expect(out.text).toBe('@Divya @Ravi\n[Image: Plan]');
    expect(out.mentionedUserIds).toEqual(['u-1']);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: ORG, id: { in: [FILE] }, scanStatus: { in: ['clean', 'pending'] } } }));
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
