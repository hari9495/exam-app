// Answer 3347 (1): the store app's WebView shows only our own origin. Built from the environment at `cap sync`
// (YX_APP_ORIGIN, YX_API_ORIGIN, the founder's domains); refuses anything that is not https.
export function appConfig(env) {
  const origin = (name) => {
    const v = env[name];
    if (!v) throw new Error(`${name} is not set`);
    const u = new URL(v);
    if (u.protocol !== 'https:' || u.origin !== v || !/^[a-z0-9.-]+(:\d+)?$/.test(u.host)) throw new Error(`${name} must be a bare https origin, got ${v}`);
    return u;
  };
  const app = origin('YX_APP_ORIGIN');
  const api = origin('YX_API_ORIGIN');
  return {
    appId: 'com.yukthix.app',
    appName: 'YukthiX',
    webDir: 'www',
    server: {
      url: `${app.origin}/yx`,
      // Our host only: any other link opens in the phone's browser (the web app's openOutside), never in the app.
      allowNavigation: [app.host],
      cleartext: false,
      // The bundled offline punch screen when our origin cannot be reached.
      errorPath: 'offline.html',
    },
    android: { allowMixedContent: false, webContentsDebuggingEnabled: false },
    // The page draws edge to edge and keeps clear of the notch and home bar itself (env(safe-area-inset-*)).
    ios: { limitsNavigationsToAppBoundDomains: true, contentInset: 'never' },
    plugins: {
      // The DeviceKey plugin answers only pages of these origins (checked natively on every call).
      DeviceKey: { appOrigin: app.origin, apiOrigin: api.origin },
      StatusBar: { overlaysWebView: true },
      // The offline check-in queue is SQLCipher-encrypted; its passphrase is kept in the Android Keystore / iOS Keychain.
      CapacitorSQLite: { androidIsEncryption: true, iosIsEncryption: true, iosKeychainPrefix: 'yukthix' },
    },
  };
}
