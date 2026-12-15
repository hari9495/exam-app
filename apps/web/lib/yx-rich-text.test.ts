jest.mock('./auth-context', () => ({ useAuth: () => ({ accessToken: 't' }) }));
jest.mock('./api-client', () => ({ API_BASE: '/api/v1', apiFetch: jest.fn() }));

import { renderHook } from '@testing-library/react';
import { apiFetch } from './api-client';
import { useColleagues } from './yx-rich-text';

const fetchMock = apiFetch as jest.Mock;

// Answer 3328: @mention searches the whole directory on the server as the person types (no first-200 cap).
describe('useColleagues', () => {
  it('asks the directory for what was typed and maps people to mention options', async () => {
    fetchMock.mockResolvedValueOnce({ people: [{ id: 'e9', name: 'Zubin Irani', workEmail: 'z@x.test', designation: 'Driver', department: 'Fleet' }] });
    const { result } = renderHook(() => useColleagues());
    const search = result.current as (q: string) => Promise<unknown>;
    expect(await search(' zu b ')).toEqual([{ id: 'e9', name: 'Zubin Irani', role: 'Driver', department: 'Fleet', email: 'z@x.test' }]);
    expect(fetchMock).toHaveBeenCalledWith('/people/directory?limit=8&q=zu%20b', {}, 't');
  });

  it('gives no mention source when switched off', () => {
    const { result } = renderHook(() => useColleagues(false));
    expect(result.current).toBeUndefined();
  });
});
