import { HIDDEN_BY_ACCESS, customRows, personalRows } from './yx-record';

describe('customRows (PPL-03 Additional details)', () => {
  it('shows what the API sent: label, class, value in words or null ("Not set"); only Personal is the person\'s to change', () => {
    const base = { options: null, required: false, canEdit: false };
    expect(
      customRows([
        { ...base, id: 'a', label: 'Forklift licence number', fieldType: 'text', dataClass: 'internal', value: 'TN70 2019 0004412' },
        { ...base, id: 'b', label: 'Blood group', fieldType: 'select', dataClass: 'personal', value: null },
        { ...base, id: 'c', label: 'Licence expiry', fieldType: 'date', dataClass: 'public', value: '2027-03-31' },
      ]),
    ).toEqual([
      { label: 'Forklift licence number', value: 'TN70 2019 0004412', cls: 'Internal', selfEdit: false },
      { label: 'Blood group', value: null, cls: 'Personal', selfEdit: true },
      { label: 'Licence expiry', value: '31 Mar 2027', cls: 'Public', selfEdit: false },
    ]);
  });
});

describe('item 106: rows follow field access', () => {
  const p = { dateOfBirth: '••••', gender: null, personalEmail: '•••• test', personalPhone: null, addressLine1: '••••', addressLine2: null, city: null, stateCode: null, postalCode: null, country: null, hideBirthday: false, maritalStatus: null };
  it('a hidden field says so (not "Not on file"); a masked one shows the mask as sent, never a broken date', () => {
    const rows = personalRows(p as never, { dateOfBirth: 'masked', gender: 'hidden', personalEmail: 'masked', personalPhone: 'hidden', address: 'masked' });
    const v = Object.fromEntries(rows.map((r) => [r.label, r.value]));
    expect(v).toMatchObject({ 'Date of birth': '••••', Gender: HIDDEN_BY_ACCESS, 'Personal email': '•••• test', 'Personal phone': HIDDEN_BY_ACCESS, 'Home address': '••••', 'Birthday (shown in directory)': 'Hidden' });
  });
});
