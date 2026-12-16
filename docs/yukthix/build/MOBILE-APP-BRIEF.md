# YukthiX phone app: the full brief (read before every step)

Founder answers: 3347 (store app now), 3350 (Android + iOS, every phone and tablet size), 3351 (gold-standard quality bar), plus 3188 (device binding), 3236g (no tracking after clock-out), 3343 (no WhatsApp), 3346 (own face model).
Approved plan: Builder 2's plan of 16 Dec 2026, with the coordinator's additions below. Anything not written here: ask the coordinator, do not guess.

Every report must include the CHECKLIST at the end with pass / fail / not yet for each line, and the size-matrix results.

## 1. What we are building
- One app for **Android and iOS** from one codebase: **Capacitor 7** in `apps/mobile` (capacitor.config.ts, android/, ios/, our plugins).
- The app loads our hosted `/yx` web app (Next.js standalone, no static export) in the WebView: same screens, same API, updates without store review.
- `apps/web/lib/native.ts` detects the app and falls back to web.
- A small **bundled offline screen** (built from the kit) punches when the server can't be reached.
- The API already has phone punch, offline sync (`POST me/sync` with clientRef), and phone binding with HR approval and "lost" (`time/devices.*`, keyed by sha256(installId)). Reuse it; extend, never duplicate.

## 2. Build order (report after a+b together)
- (a) Shell, sign-in, biometric unlock, push notifications.
- (b) Device key, binding, signed online and offline punches; server checks; API e2e.
- (c) Field-staff background location (setting off by default).
- (d) Self-service screens in the app (already on the web), then the store listing pack.
- Migrations: 202617z0001141 to 1149 only. Deploy only. Never migrate diff, reset or dev.

## 3. Design (strong, modern, from the kit only)
- Build from the existing kit designs, exactly. No new layouts:
  - `Screens/Mobile shell/MOB-01 First run`, `MOB-02 Tab bar and Home`, `MOB-03 Settings and security` (src/screens/portals/mob-0*.stories.tsx, mobile-shell.tsx);
  - `Screens/Mobile/Home tab, first run, Time and Pay`, and `Requests and Me tabs` (settings/mobile-home, mobile-me);
  - `TIM-12 Mobile check-in sheet`.
- Missing screens go into the kit as stories FIRST, in the same style. The coordinator shows them to the founder before they are wired:
  - offline punch;
  - field-tracking consent and the "tracking on" notice;
  - device-link waiting and approved;
  - lost phone;
  - biometric unlock;
  - tablet layouts.
- Follow Apple Human Interface Guidelines and Material 3 behaviour inside our kit:
  - native back gesture, bottom tab bar, pull to refresh;
  - haptics on punch;
  - numeric keyboard and one-time-code autofill for codes;
  - system dark mode;
  - motion that respects reduce-motion.
- Accessibility: WCAG 2.2 AA. TalkBack and VoiceOver labels on every control. Touch targets at least 44x44.
- House rules still apply:
  - no page scroll unless the content needs it;
  - toasts for done messages;
  - no disabled confirm buttons;
  - clickable things look clickable;
  - spacing tokens;
  - design-live, design and kit guards green.

## 4. Every phone and tablet size (answer 3350)
Test each screen portrait, and landscape where the screen allows:

| Group | Sizes |
|---|---|
| Small phones | 320x568, 360x640 |
| Android | 360x800, 412x915 |
| iPhone | 375x667, 390x844, 430x932 |
| Foldable | 280x653 folded, 717x512 open |
| Tablets | 768x1024, 820x1180, 1024x1366, Android 800x1280 |

- Safe areas: notch, home bar and Android gesture bar, via env(safe-area-inset-*) and Capacitor settings.
- System font scale up to 200%: nothing clipped or overlapping.
- Tablets (768 px wide and up) get the kit's desk shell with the side rail, never a stretched phone. Under 768 px: the phone screens. The size matrix still checks both.
- Rotation keeps state. Dark mode follows the system.
- A Playwright matrix over all mobile and tablet stories at all sizes checks: no horizontal scroll, nothing cut off, targets at least 44 px, axe clean.

## 5. Security: OWASP MASVS v2 L2 + MASVS-RESILIENCE, checked with OWASP MASTG tests (answer 3351)

### Storage
- The refresh token stays in its HttpOnly cookie in the WebView cookie store (page JavaScript can never read it). It is useless off the phone, because every refresh also needs the hardware key's signature. The app's cookie store is excluded from backups. Other secrets (device key) only in Keychain or Keystore, hardware-backed. (Decided 16 Dec.)
- No secrets, keys or PII in the bundle, logs, WebView cache or backups: `android:allowBackup=false`, iOS files excluded from backup.

### Network
- TLS only, no cleartext (network security config / ATS).
- Certificate pinning with backup pins and a written rotation plan. Show the coordinator before shipping pins.

### WebView
- `server.url` is our origin only, and `allowNavigation` is our host only. Other links open in the system browser.
- No file access. No remote debugging in release builds.
- The native bridge answers only pages from our origin (origin check in our plugin). Test: a page from another origin can't call the device-key plugin.
- Keep the web CSP.

### Screen privacy
- FLAG_SECURE on payslip, salary, bank and ID screens.
- iOS blurs the app-switcher snapshot.

### Device key and integrity
- At binding, a non-exportable P-256 key is created in Android Keystore (StrongBox if present) or the iOS Secure Enclave.
- The public key and attestation are stored on time_device (new column).
- Play Integrity / App Attest at binding, and again once a day per phone at refresh. Real checks need the founder's Google Cloud project and Apple team id. Until then a real phone's attestation is refused (503), never trusted unchecked.
- Root, jailbreak, emulator, debugger and hooking signals go to the server and are flagged for HR. They are refused only if the company setting says refuse (default: flag).
- Release builds are obfuscated (R8) and signed. The **signing keys stay with the founder** (Play App Signing, Apple certificates).
- Dev attestation (for emulators) is accepted only with a dev flag. The flag is impossible in production: refuse at boot when NODE_ENV=production, with a test.

### Session (3188)
- Keep the HR approval and the lost/replaced flow.
- Short access token.
- The refresh token is bound to the device key. Each refresh carries a signature over sha256(refresh token) plus a timestamp, accepted within 2 minutes. Refresh tokens rotate on every use, and a reused token revokes the whole session family. (Decided 16 Dec; no separate nonce round-trip.)
- Lost phone: refresh is refused and sessions are revoked.
- Remote sign-out works within one refresh.
- Biometric unlock is a local app lock at app open and on return after a timeout (BiometricPrompt / Face ID; device passcode as fallback). No deep link or notification tap may skip it. No biometric data reaches us. Setting `attendance.app_biometric`, default on.
- Biometric re-auth for pay screens is a setting.

### Signed punches (tamper-evident)
- Every punch, online or offline, is signed. The signed data:
  - installId and clientRef;
  - kind, device time, lat/lng/accuracy and Wi-Fi;
  - monotonic elapsed-since-boot and boot id;
  - the Android mock-location flag;
  - prevHash, which chains the queue.
- The server checks the signature, the chain (no gaps or reordering) and the clock. Time is rebuilt from server time at sync minus the elapsed delta when the boot id matches; otherwise it is flagged.
- Offline age limit: setting `attendance.offline_max_hours`, default 72.
- Refused outright: a bad signature or a broken chain.
- Kept but flagged for HR: a clock problem or mock location. Never accepted silently.
- A clientRef already accepted is idempotent: same result, no second punch.
- A punch signed by a device marked lost is refused, even if it was made before the loss report and synced after. Flag it for HR.

### Field tracking (DPDP)
- Reuse the existing setting `field.tracking` (TIM-32), with `field.trail_retention_days`: off by default, per role or person.
- Consent screen, recorded in the existing consent records.
- Runs only during the shift. Never outside shift or after clock-out (3236g).
- A persistent "tracking on" notice; Android uses a foreground-service notice.
- The person can see their own track.
- Points are kept under `field.trail_retention_days`.
- Negative tests for each rule.

### Supply chain
- Plugin versions pinned.
- Licence list in the first report. Only MIT, Apache or BSD without the coordinator's OK.
- Planned plugins:
  - @capacitor/geolocation, @capacitor/network, @capacitor/push-notifications;
  - @capacitor-community/background-geolocation, @capacitor-community/sqlite;
  - @aparajita/capacitor-biometric-auth, @aparajita/capacitor-secure-storage;
  - our own device-key and attestation plugin.
- npm audit and OSV scan clean. SBOM produced in CI.
- CI scans: MobSF static scan of the APK and IPA with no high findings; gitleaks on apps/mobile.

## 6. Quality ("no bugs" = tested, not promised)
- Every screen has positive and negative tests.
- Appium e2e for every flow:
  - Android emulator, phone and tablet profiles (location via adb emu geo fix, fingerprint via adb emu finger touch);
  - iOS simulator, iPhone SE and iPad, on a macOS GitHub Actions job.
- The macOS job runs only on workflow_dispatch and on main PRs, never on every push.
- Hard cases:
  - offline and slow 3G;
  - airplane mode toggled mid-punch;
  - app killed mid-sync;
  - rotation and low battery;
  - font scale 200%.
- Crash-free: no unhandled promise or native crash in any run.
- Privacy-safe crash reporting: no PII, off unless the company allows it. Name the tool and its licence.
- Performance budgets, on a mid-range Android emulator profile; measure and report:
  - cold start under 2.5 s;
  - punch tap to confirmation under 1 s online;
  - 60 fps scrolling;
  - app under 30 MB.
- Signature and chain checks: unit tests plus API e2e with a software key using the same algorithm.
- Before store release: one real-device pass (founder or team, or Firebase Test Lab), and an outside security test (on the go-live list).
- House rules:
  - heavy steps (tsc/jest/vitest) run one at a time, with --maxWorkers=2 and the 6 GB heap for API tsc;
  - cap every wait loop;
  - headless browsers only, never the Claude browser pane;
  - new tables go in the rls-isolation list and company deletion;
  - new settings get a Settings menu entry and a kit entry;
  - merge the latest test/yukthix-main before reporting.

## 7. Founder to-dos (never create accounts; list them for the coordinator)
- **Apple developer account:** Apple Developer Program as an organisation. Needs a D-U-N-S number; USD 99 a year.
- **Google Play developer account:** Google Play Console as an organisation. USD 25 once, plus organisation verification.
- **Notifications:** a Firebase project (FCM) and an APNs key.
- **Store listing:**
  - app name, icon and store text;
  - privacy policy URL;
  - Play Data safety form.
- **Location video:** Google's background-location declaration plus a short video. The builder scripts it.
- **Store review:** a test account for the reviewers.
- **Signing keys:** they stay with the founder.

## CHECKLIST (copy into every report: pass / fail / not yet)

**Platform**
- [ ] Android build runs on the emulator, phone and tablet
- [ ] iOS build runs on the simulator, iPhone SE and iPad
- [ ] Size matrix: every screen and every size passes
- [ ] Safe areas, 200% font, rotation, dark mode

**Design**
- [ ] Only kit designs used; new screens added as stories and shown to the founder first
- [ ] WCAG 2.2 AA, screen-reader labels, 44 px targets

**Security**
- [ ] MASVS storage: hardware keys, no PII in logs or backups
- [ ] Network: TLS only, pinning plan approved
- [ ] WebView: origin lock, bridge origin check (test)
- [ ] FLAG_SECURE / app-switcher blur on sensitive screens
- [ ] Device-bound refresh, lost-phone revoke, remote sign-out
- [ ] Signed punches: signature, chain, clock, idempotent, lost-device refusal (tests)
- [ ] Integrity / attestation at binding and daily; signals flag or refuse (`attendance.device_integrity`); dev flag impossible in production (test)
- [ ] Field tracking: consent, shift-only, notice, own track, retention (tests)
- [ ] Licences listed and approved; audit, OSV, SBOM, MobSF and gitleaks clean

**Quality**
- [ ] Appium e2e on Android and iOS, including offline and failure cases
- [ ] Zero crashes in the runs
- [ ] Performance budgets measured
- [ ] Positive and negative tests on every screen
