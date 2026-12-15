# Lockdown blocked apps: what proctoring tools block, and what we should add to SEB (research note)

Date: 15 Dec 2026. Research only. No code changed. Public pages only.
Config checked: `packages/shared/src/seb/seb-config.ts` (the `PROHIBITED_EXECUTABLES` list, all `os: 1`, `strongKill: true`).

Confidence key: H = vendor or official page says it. M = one decent third-party source (sandbox report, IT guide, forum with several users). L = single weak source or marketing claim. "Not found" = no public page gave the name. I did not guess names.

## 0. Our list today (read from the file)

anydesk, teamviewer, tv_w32, tv_x64, rustdesk, remoting_host (Chrome Remote Desktop), msra, mstsc, vncviewer, vncserver, zoom, discord, whatsapp, telegram, slack, skype, ms-teams, teams. 18 names, Windows only. Nothing for macOS.

## 1. What OnVUE and the others block (short table)

| Vendor | Closed or blocked apps | VM | Remote access / screen sharing | Other rules | Source |
|---|---|---|---|---|---|
| Pearson VUE OnVUE (Browser Lock) | Blocks other software during the exam, "including Photoshop, screen capture tools, screen-sharing tools, and screen-mirroring tools". Also blocks keyboard shortcuts that switch apps. Candidate must close everything in Task Manager (Processes and Services). No named list published. Approved accessibility software may run. | Pearson requirement pages list VMs as not allowed (H, UK and NES pages) | Screen-sharing and mirroring tools blocked. No remote-desktop tool is named in the PDF. | Win 10/11 64-bit (not S mode), macOS 14+. No Linux or ChromeOS. No VPN or proxy. One monitor only, no touch screen. 6 Mbps down / 2 Mbps up. Webcam 640x480 at 10 fps, no filters (incl. Apple Reactions). No Bluetooth speakers or headphones. Genuine Windows check. Mac app is "proctorapp" and needs Camera, Microphone, and maybe Automation and Input Monitoring permission. Phone only for check-in. Ports 80, 443, 1935 open. | OnVUE technical requirements PDF v26.7.1 (Jul 2026); Pearson requirements page |
| OnVUE "system test" | Checks webcam, microphone, network speed/ports, and that the secure browser runs, on the same machine and network you will test on. | | | Pearson says run it on the same equipment and network. (Details come from search summaries of Pearson pages, M.) | pearsonvue.com/us/en/onvue/requirements.html |
| Prometric ProProctor | No named app list found in public pages. | VMs and remote desktop connections "will not be permitted" (M, Prometric FAQ via NH Insurance Dept PDF). Admin-role accounts not compatible. | Not found | No dual monitors, laptop or desktop only, no VPN | prometric.com/proproctorcandidate; mm.nh.gov ProProctor FAQ |
| PSI Secure Browser | Checks for prohibited background processes; list set per exam program. Only named example: NVIDIA GeForce Experience overlay and Game Stream flagged (M). | Not found | Not found | Stalls at security check if background process cannot be closed | examsupport.wur.nl PSI/NVIDIA KB PDF; aat.typeform.com PSI Bridge FAQ |
| Respondus LockDown Browser | Categories only: screen capture, messaging, screen-sharing, network monitors, VM and remote desktop. Named examples in university guides: Screencastify, Google Remote Desktop, McAfee True Key (McAfee.TrueKey.Service.exe), SensibleVision FastAccess, Siri (macOS). Shows "Blocked Application Detected" with the program name. | Blocked (VM host apps, Windows emulators); can false-positive | Remote desktop blocked | No Linux, no VPN | support.respondus.com article 4409604259611; Maine, TAMU, CSULB, GRCC pages |
| Proctorio | No public list. Says it stops unauthorised apps from starting (e.g. Cluely). | VMs not permitted (Ohio Univ., Utah State guides) | Screen share required; virtual webcams, mics and speakers rejected | Proxy or VPN may break it | proctorio.com/blog/how-proctorio-blocks-cluely; help.ohio.edu; miamioh.edu |
| Honorlock | Desktop app ("Honorlock Application") blocks locally installed apps incl. local AI tools; admin can allow named apps and block all others. Extension blocks tabs and web tools. No process list published. | Parallels, VirtualBox, Hyper-V, VMware named (M, Univ. of Arkansas) | Not found | Chrome 120+, Windows 10/11, macOS 13+ (Colorado page, M) | honorlock.com/blog/what-is-cluely-how-to-block-it; it.umn.edu Honorlock app vs extension |
| HackerRank Desktop App (comparison, not asked but useful) | Blocks LLM apps, video conferencing, messaging; closes tools "such as Cluely and Ultracode"; "Force Close All Apps" button | Will not run in a VM | Remote access blocked, screen sharing blocked | One non-mirrored display; webcam and screen permission | hackerrank-knowledge-base.help.usepylon.com/articles/5973590014 |
| Mercer Mettl, HackerEarth (via a third-party guide, L) | Mettl blocks TeamViewer-type tools, remote desktops, VMs and force-closes other apps at launch. HackerEarth shows "remote access detected". | Blocked | Blocked | | aceround.app/blog/can-hackerrank-detect-remote-access |
| ProctorU (search snippet only, page returned 403) | Lists TeamViewer, AnyDesk, Splashtop, Chrome Remote Desktop as remote-control apps (L, snippet) | | | School decides the rules | support.proctoru.com articles 46589198199565 |

Take-away: none of the big vendors publish a process-name list. They publish categories (screen capture, screen sharing, remote access, messaging, VM, AI overlay) and show the offending program name only when blocked. Any name list we make must come from SEB docs, vendor install facts, and our own tests.

## 2. Proposed list to ADD to our SEB config

How to read "Windows executable": SEB matches the process name, case-insensitive. We store it without `.exe` (our existing convention). "SEB default" means SEB 3.x release notes say SEB already blocks it by default (so adding it is harmless and only makes our Config Key explicit).

macOS rule (from SEB docs): apps are matched by the reverse-domain Identifier (os 0). Command-line (BSD) processes are matched only by Executable name. The `os` number meaning (0 = macOS, 1 = Windows) comes from SEB's settings format, not from a page I fetched, so confidence M. Confirm with the SEB Config Tool before coding.

### 2a. Remote access (7 names)

| App | Windows executable | macOS identifier | Conf. | Already in our list? | Source |
|---|---|---|---|---|---|
| Splashtop | SRService, SRManager, SRFeature (Streamer) | Not found | M | No. SEB default since 3.6.0 | techloris.com/library/software/splashtop/splashtop-streamer; safeexambrowser.org/windows/win_release_notes_en.html |
| Parsec | parsecd, pservice | tv.parsec.www | H (mac), M (Win) | No | formulae.brew.sh/api/cask/parsec.json; support.parsec.app/hc/en-us/articles/32361337408916 |
| AnyViewer | AnyViewer, RCService, RCClient, AVCore | Not found | M | No | any.run sandbox reports; advanceduninstaller.com AnyViewer pages |
| Supremo | Supremo, SupremoHelper, SupremoSystem, SupremoService | Not found | M | No | freefixer.com/library/file/Supremo.exe-83494; supremocontrol.com |
| UltraViewer | Name not found on a public page | Not found | L | No. SEB default since 3.10.3 | SEB win release notes |
| ToDesk | Name not found on a public page | Not found | L | No. SEB default since 3.10.2 | SEB win release notes |
| Windows Quick Assist | Name not found on a public page (named as a remote tool by HackerRank guide) | n/a | L | No | aceround.app/blog/can-hackerrank-detect-remote-access |

macOS identifiers for tools we already block (add the os 0 rows): AnyDesk `com.philandro.anydesk` (H, fleetdm.com/software-catalog/anydesk); RustDesk `com.carriez.rustdesk` (H, formulae.brew.sh/api/cask/rustdesk.json). TeamViewer, Zoom, Slack, Discord, Telegram, WhatsApp, Skype, Teams macOS identifiers: not researched here (not a gap in public info, just out of scope); get them from Homebrew cask pages or Fleet pages in the same way.

### 2b. Screen recorders and streamers (2 names)

| App | Windows executable | macOS identifier | Conf. | Already? | Source |
|---|---|---|---|---|---|
| OBS Studio | obs64 | com.obsproject.obs-studio | H (mac, bundle) / M (Win) | No. SEB default since 3.6.0 | formulae.brew.sh/api/cask/obs.json; github screen-capture list (via search result) ; SEB release notes |
| Bandicam | bdcam | Not found | L (one list only) | No | awesome.ecosyste.ms/projects/github.com%2Fcynegeirus%2Fscreen-capture-applications |

Not found: Screencastify is a Chrome extension (no separate process; SEB's own browser already has no extensions). NVIDIA GeForce Experience overlay: process name not verified (PSI names it as a problem).

### 2c. Virtual cameras (1 name; 3 unknown)

| App | Windows executable | macOS identifier | Conf. | Already? | Source |
|---|---|---|---|---|---|
| ManyCam | ManyCam | Not found | M | No | webrtc.googlesource.com ensure_webcam_is_running.py (checks `ManyCam.exe`) |
| OBS Virtual Camera | Runs inside obs64 (no separate process) | same as OBS | M | Covered by OBS | obsproject.com |
| XSplit VCam | Not found | Not found | n/a | No | n/a |
| Snap Camera | Not found | Not found | n/a | No | n/a |

### 2d. Messaging and meetings (2 names; GoTo and Meet unknown)

| App | Windows executable | macOS identifier | Conf. | Already? | Source |
|---|---|---|---|---|---|
| Signal | Not found on a public page | org.whispersystems.signal-desktop | H (mac) | No | fleetdm.com/software-catalog/signal |
| Webex | CiscoCollabHost (H), atmgr (M), webexhost / CiscoWebExStart (M) | Cisco-Systems.Spark | H | No | help.webex.com/en-us/article/dluqwo; fleetdm.com/software-catalog/webex; community.cisco.com |
| Google Meet "desktop" | No native app named in my sources (Meet is a browser/PWA; runs inside Chrome) | n/a | L | n/a | not verified |
| GoTo (GoToMeeting) | Not found | Not found | n/a | No | n/a |

Already in our list and correct: slack, discord, telegram, whatsapp, skype, ms-teams, teams, zoom. Guilded and other Discord forks are SEB defaults since 3.9.0.

### 2e. AI desktop apps (3 names; 2 unknown)

| App | Windows executable | macOS identifier | Conf. | Already? | Source |
|---|---|---|---|---|---|
| ChatGPT desktop | Not found | com.openai.chat (may be the old "ChatGPT Classic" app; the new app's id not confirmed) | M | No | fleetdm.com/software-catalog/chatgpt; help.openai.com/en/articles/20001276 |
| Claude desktop | Not found | com.anthropic.claudefordesktop (helper: com.anthropic.claudefordesktop.helper) | H (mac) | No | fleetdm.com/software-catalog/claude |
| Perplexity | Not found | ai.perplexity.macv3 | H (mac) | No | formulae.brew.sh/api/cask/perplexity.json |
| Microsoft Copilot | Not found | Not found | n/a | No | n/a |
| Google Gemini desktop | Not found | Not found | n/a | No | n/a |

### 2f. AI cheating and invisible-overlay tools (2 names, low confidence; 5 unknown)

| Tool | Windows executable | macOS name or process | Conf. | Already? | Source |
|---|---|---|---|---|---|
| Cluely | cluely (from `cluely-setup.exe` downloaded from downloads.cluely.com) | Not found (no public bundle id) | M (Win) | No | any.run/report/beae47d6...5b76/3dfb11b8-e407-4044-93d6-cd38f7a477bf |
| Parakeet AI | Not found | process `pmodule` (users on a Final Round AI community thread, a competitor's site) | L | No | finalroundai.com/community/t/tried-parakeet-ai-for-my-google-loop-prep-and-the-activity-monitor-process-name-thing-stressed-me-out/159 |
| Interview Coder | Not found. A detection write-up says it is found by product name, file metadata and file hash, but gives no values. | Not found | n/a | No | detectionsforcatchingbaddies.substack.com/p/ai-process-detector-identifying-interview |
| Final Round AI | Not found. Vendor says the app hides from Dock and Taskbar. | Not found | n/a | No | finalroundai.com blog (vendor claim) |
| LockedIn AI | Not found (search for it was refused by the search tool) | Not found | n/a | No | n/a |
| Ultracode | Not found. HackerRank's own page names it as a tool Desktop App Mode closes. | Not found | n/a | No | hackerrank-knowledge-base.help.usepylon.com/articles/5973590014 |
| Leetcode Wizard | Not found. Listed for Windows and Mac. | Not found | n/a | No | alternativeto.net/software/leetcode-wizard/about |

Cautions: `pmodule` is a very short, generic name. Add it only after we confirm on a real Mac that it belongs to Parakeet, or we may kill an unrelated process. `cluely` as a Windows name is from a sandbox run of the vendor's installer, so test it on a real install before relying on it. Cheating tools are new and rename often, so a name list will always lag; see section 3.

### 2g. VM tools (4 products; executable names not verified from public pages)

Honorlock and Mettl/Proctorio guides name Parallels, VirtualBox, Hyper-V, VMware as the products they look for. I did not find a public page giving the process names. Common names I would check on a test machine, all L until tested: VirtualBox / VirtualBoxVM / VBoxSVC, vmware / vmware-vmx, vmwp (Hyper-V worker), Parallels (prl_client_app, mac). For macOS VirtualBox the only value found is a package pattern `org.virtualbox.app.VirtualBox` (M, formulae.brew.sh/api/cask/virtualbox.json), not a verified bundle id.

Better control than names: SEB itself refuses to start in a VM (see section 3). Keep `allowVirtualMachine` false (our config does not set it, and SEB's default is to refuse). Add a unit test that the generated plist does not enable it.

### Count of names proposed (new, not already in our list)

| Category | New names | Notes |
|---|---|---|
| Remote access | 7 | 2 are SEB defaults with no exe name found |
| Screen recorders | 2 | |
| Virtual cameras | 1 | 3 more unknown |
| Messaging and meetings | 2 (Signal, Webex) | GoTo, Meet unknown |
| AI desktop apps | 3 | Copilot, Gemini unknown |
| AI cheating tools | 2 (both low confidence) | 5 unknown |
| VM tools | 4 products | exe names L |
| Total | 21 | plus macOS os 0 rows for AnyDesk and RustDesk, which we already block on Windows |

## 3. What SEB cannot catch (input for the later C1 item)

What SEB docs say it does (checked):

- Prohibited processes: Windows match by Executable (name), Original Name takes priority when present; there is no path field on prohibited entries. Identifier on Windows can be a window-title substring for processes with no main window. macOS matches apps by bundle Identifier, and command-line (BSD) processes only by Executable name. "Force quit" kills silently; without it SEB asks the user to quit, then kills if it cannot. Since SEB 2.1.7 a default list is always on (can be un-ticked, not removed). Sources: safeexambrowser.org/windows/win_usermanual_en.html; safeexambrowser.org/macosx/mac_usermanual_en.html; seb-mac 2.2.1 release notes via newreleases.io.
- With "Monitor processes" on, SEB hides windows of non-permitted processes, and kills them if it cannot hide them. "Create new desktop" (what we use) puts the exam on a separate desktop so other apps are unreachable, but may break some tools. Source: Windows manual.
- Virtual machines: SEB checks at start-up and refuses to run unless "Allow SEB to run inside virtual machine" is set (both manuals).
- Screen capture: "Allow screen capture / PrintScreen" controls PrintScreen and macOS Cmd-3/Cmd-4. macOS has separate settings for screen recording and window capture. Screen sharing is blocked by default on macOS (red lock screen if started) and the Windows setting "Allow remote session/screen sharing" is off by default. SEB 2.2 added blocking of third-party screen sharing and running inside a remote session; 3.10.2 improved remote-session detection; 3.10.0 added "basic window protection" (not explained) and blocking of injected keyboard input. Source: SEB Windows release notes.

What SEB cannot do (gaps and limits):

1. It matches names only. A renamed or newly released exe (Windows) or a new bundle id (macOS) is not caught. Windows "Original Name" helps if the vendor leaves metadata in. AI cheating tools change names often and some hide from Dock/Taskbar, but they still show as processes; none of the public pages claim otherwise.
2. SEB docs do not say it detects windows that are excluded from capture (Windows display-affinity flag) or macOS windows with sharing type "none". These are what Cluely-style overlays use (per Interview Coder and Hyring blog posts, vendor-biased, M). The manual does not describe any overlay or display-affinity check beyond hiding and killing non-permitted processes. So an overlay running as an unlisted process on the same desktop is outside what SEB documents catching.
3. It does not see other devices. A phone, tablet, second laptop, or smart glasses is invisible to SEB. Only a camera or human proctor sees that.
4. It does not see audio. Tools that listen to the room or to system audio and whisper answers are not detected.
5. VM detection can be fooled by hardened VMs or by running the exam in the VM host's guest-hidden mode. SEB says only that it "detects" virtual environments; no public detail on how, so we cannot judge how strong it is. Remote sessions are only detected by a toggle, and the manual does not explain how.
6. Hardware capture (HDMI capture card, second PC) is not visible to software. Multiple displays are limited only by a setting (display count); remember OnVUE bans multiple monitors outright.
7. SEB cannot stop permitted apps from touching files or the network, and a tool running before SEB starts as a service or driver can keep running if it is not on the list and is not a window process (the manual recommends a managed computer or VDI for third-party apps). If SEB lists a process "Active" but "Force quit" is off, the candidate can refuse; we use strongKill true, which is right.
8. macOS gap in OUR config: every entry is `os: 1`. A Mac candidate has no prohibited-process rules from us beyond SEB's own defaults. This is the biggest gap and is cheap to close with os 0 rows (apps by identifier, BSD by name).
9. The Config Key proves the candidate ran SEB with our settings, not that the machine is clean. A server-side check cannot see overlay tools either. Pair SEB with a webcam or screen proctoring flag, behaviour signals (paste, fast answers, focus loss), and question design for high-stakes tests. Several vendors (Codility, HackerRank, Talview, Proctorly) say overlays that hide from screen sharing need desktop-level checks plus human review; they make marketing claims, so treat this as direction, not proof.

Open verification items before coding: confirm `os` values and `allowVirtualMachine` key name in the Config Tool; check the SEB 3.x default list on a real install (our config may duplicate it); test each proposed Windows name on a real machine; get macOS identifiers for the apps we already block.

## 4. Sources

SEB
- https://safeexambrowser.org/windows/win_usermanual_en.html
- https://www.safeexambrowser.org/macosx/mac_usermanual_en.html
- https://www.safeexambrowser.org/windows/win_release_notes_en.html (read first 100,000 of ~118,000 characters)
- https://newreleases.io/project/github/SafeExamBrowser/seb-mac/release/2.2.1 (seen through search result text)

Proctoring vendors
- https://www.pearsonvue.com/content/dam/VUE/vue/en/documents/tech-specs/online-proctored/onvue-technical-requirements.pdf
- https://www.pearsonvue.com/us/en/onvue/requirements.html
- https://www.prometric.com/proproctorcandidate ; https://mm.nh.gov/files/uploads/nhid/documents/proproctor-faqs.pdf
- https://examsupport.wur.nl/cms/uploaded_images/12634965_Nvidia_KB.pdf ; https://aat.typeform.com/to/Vpv6qA8I
- https://support.respondus.com/hc/en-us/articles/4409604259611-Idenity-management-security-programs-interfere-with-the-browser ; https://umbc.atlassian.net/wiki/spaces/faq/pages/30750319 ; https://www.csulb.edu/sites/default/files/document/respondus_lockdown_and_monitor_troubleshooting_guide.pdf ; https://tdx.maine.edu/TDClient/2624/Portal/KB/PrintArticle?ID=134474
- https://proctorio.com/blog/how-proctorio-blocks-cluely ; https://help.ohio.edu/TDClient/30/Portal/KB/Article/91/Getting-Started-with-Proctorio-Students
- https://honorlock.com/blog/what-is-cluely-how-to-block-it/ ; https://it.umn.edu/services-technologies/how-tos/canvas-understand-difference-between
- https://hackerrank-knowledge-base.help.usepylon.com/articles/5973590014
- https://www.codility.com/1p/cheating-apps-detection/
- https://www.aceround.app/blog/can-hackerrank-detect-remote-access/
- https://docs.talview.com/candidates/system-diagnostics/talview-secure-browser-tsb-compatibility/what-causes-the-restricted-software-error-screen-in-tsb.md
- https://support.proctoru.com/hc/en-us/articles/46589198199565-Remote-Control-Applications (403 on fetch; used via search snippet only)

AI cheating tools
- https://any.run/report/beae47d6ebadef6433bb5e8f455481d64b39c6d4bb99a283ad05cba3e75b5b76/3dfb11b8-e407-4044-93d6-cd38f7a477bf
- https://finalroundai.com/community/t/tried-parakeet-ai-for-my-google-loop-prep-and-the-activity-monitor-process-name-thing-stressed-me-out/159
- https://detectionsforcatchingbaddies.substack.com/p/ai-process-detector-identifying-interview
- https://www.finalroundai.com/blog/can-cluely-be-detected ; https://www.interviewcoder.co/blog/is-ultracode-detectable-2026 ; https://alternativeto.net/software/leetcode-wizard/about (competitor and listing pages, L)
- https://dev.to/vaibhav_devere/ai-cheating-in-technical-interviews-is-invisible-to-interviewers-heres-how-we-detect-it-4bdo

App identifiers
- https://fleetdm.com/software-catalog/chatgpt ; /claude ; /signal ; /webex ; /anydesk
- https://formulae.brew.sh/api/cask/obs.json ; /parsec.json ; /perplexity.json ; /rustdesk.json ; /virtualbox.json
- https://help.webex.com/en-us/article/dluqwo/Executable-files-used-by-Webex-App-on-Windows
- https://support.parsec.app/hc/en-us/articles/32361337408916-Loader-and-Service-update-for-Parsec-150-88-or-later
- https://techloris.com/library/software/splashtop/splashtop-streamer
- https://www.freefixer.com/library/file/Supremo.exe-83494/ ; https://www.advanceduninstaller.com/AnyViewer-6eeb39c6941d5536f210ba7d814e5400-application.htm
- https://webrtc.googlesource.com/src/+/cb2b133bf0a9c014ebff2753e3f82175cbaf0eb3/tools_webrtc/ensure_webcam_is_running.py
- https://awesome.ecosyste.ms/projects/github.com%2Fcynegeirus%2Fscreen-capture-applications
- https://help.openai.com/en/articles/20001276-moving-to-the-new-chatgpt-desktop-app
