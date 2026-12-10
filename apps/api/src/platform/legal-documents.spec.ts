import { actionFor, standing } from './legal-documents.service';

// W-021 YX-SEC-28: re-acceptance on a material change, a banner for a non-material one. Positive and negative.
const doc = (id: string, version: number, material: boolean, kind = 'terms') => ({ id, organizationId: null, kind, locale: 'en', version, title: 't', body: 'b', material, placeholder: false, publishedAt: new Date() });
const act = (documentId: string, action: string, at: string) => ({ documentId, action, at: new Date(at) });

describe('legal standing (YX-SEC-28)', () => {
  it('a person who never accepted must accept the current version', () => {
    expect(standing([doc('t1', 1, true)], [])).toEqual([{ document: expect.objectContaining({ id: 't1' }), required: true, banner: false }]);
  });
  it('after accepting there is nothing to do; a non-material v2 only shows a banner', () => {
    expect(standing([doc('t1', 1, true)], [act('t1', 'accepted', '2026-12-01')])).toEqual([]);
    expect(standing([doc('t1', 1, true), doc('t2', 2, false)], [act('t1', 'accepted', '2026-12-01')])).toEqual([{ document: expect.objectContaining({ id: 't2' }), required: false, banner: true }]);
  });
  it('a material v3 asks again, even of someone who accepted v2', () => {
    const docs = [doc('t1', 1, true), doc('t2', 2, false), doc('t3', 3, true)];
    expect(standing(docs, [act('t2', 'accepted', '2026-12-01')])[0]).toMatchObject({ document: { id: 't3' }, required: true });
    expect(standing(docs, [act('t3', 'accepted', '2026-12-05')])).toEqual([]);
  });
  it('negative: a withdrawal after the acceptance counts as not accepted', () => {
    expect(standing([doc('n1', 1, true, 'privacy_notice')], [act('n1', 'acknowledged', '2026-12-01'), act('n1', 'withdrawn', '2026-12-02')])[0].required).toBe(true);
  });
  it('notices are acknowledged, terms accepted', () => {
    expect(actionFor('privacy_notice')).toBe('acknowledged');
    expect(actionFor('employee_privacy_notice')).toBe('acknowledged');
    expect(actionFor('terms')).toBe('accepted');
  });
});
