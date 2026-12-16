import { devicePlugin, isNativeApp, nativePlatform, punchMessage, refreshProofHeaders } from './native';

type W = { Capacitor?: unknown };

describe('store app bridge (answer 3347)', () => {
  afterEach(() => delete (window as unknown as W).Capacitor);

  it('in a browser: not native, no plugin, no refresh headers', async () => {
    expect(isNativeApp()).toBe(false);
    expect(nativePlatform()).toBe('web');
    expect(devicePlugin()).toBeNull();
    expect(await refreshProofHeaders()).toEqual({});
  });

  it('in the app: the phone signs the refresh; a failing plugin sends no proof', async () => {
    const refreshProof = jest.fn(async () => ({ signature: 'c2ln', ts: 1765000000 }));
    (window as unknown as W).Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { DeviceKey: { refreshProof } } };
    expect(nativePlatform()).toBe('android');
    expect(await refreshProofHeaders()).toEqual({ 'x-device-proof': 'c2ln', 'x-device-proof-time': '1765000000' });
    refreshProof.mockRejectedValueOnce(new Error('no key'));
    expect(await refreshProofHeaders()).toEqual({});
  });

  it('signs the same punch message the API checks', () => {
    // Same string as apps/api/src/time/device-key.spec.ts.
    expect(punchMessage({ installId: 'i', clientRef: 'c', kind: 'out', punchedAt: 't' })).toBe('["yx-punch-v1","i","c","out","t",null,null,null,null,null,null,false,null,null]');
  });
});
