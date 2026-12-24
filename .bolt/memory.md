# Project memory

## Product intent & audience

- **PROJECT X-CORE**: a two-phone device-management system where an ADMIN phone monitors and controls a linked CLIENT phone.
- Core flows: role selection (ADMIN/CLIENT) → real QR/6-digit pairing with CLIENT approval → live device dashboard (battery, network, online status) → device control panel (brightness, volume, flashlight, Wi-Fi, Bluetooth, hotspot, screen share) → unpair/revocation.
- User demands strict honesty in functionality: no fake data, no simulated success, no decorative QR codes, no silent permission bypass, no hidden surveillance. Anything unsupported must be labeled UNSUPPORTED or NEEDS CLIENT APPROVAL.
- End goal includes a native Android APK; current environment can't build one, so a working web/PWA implementation ships first with a clear list of what needs native work (user accepted this in the last turn).

## Brand personality & voice

- Honest, precise, transparency-first: always report real state, never overstate completion.
- Status vocabulary used consistently: WAITING FOR CLIENT, CONNECTED (only after confirmed approval), OFFLINE, LAST SEEN, UNSUPPORTED, NEEDS CLIENT APPROVAL.
- Tagline: "CONTROL YOUR UNIVERSE".

## Visual design & UX direction

- Dark sci-fi aesthetic: dark navy/black backgrounds, cyan glow accents, an "X orb" logo element.
- Preserved original design language: pairing modal, device cards, sliders, glowing buttons.
- Built with Vite + React, Tailwind classes, lucide-react icons, `@/` path alias (per `.bolt/prompt`).
- Key UX patterns: 10-minute pairing countdown with refresh/cancel; explicit Approve/Reject screen on CLIENT showing requester identity; visible sharing banner with Stop Sharing on both sides; control panel checks support and waits for CLIENT-reported results before showing success/failure.

## Decisions, constraints & rationale

- **Supabase used instead of Firebase** (provisioned in this environment); plays the same role: auth, pairing requests, linked devices, live status (~15s heartbeats), commands, action results, event history.
- Web/PWA approach chosen because the workspace cannot compile Android APKs or access GitHub; user was told this explicitly.
- QR contains pairing tokens only — never passwords or private credentials; pairing requests are single-use and expire.
- Database schema includes additive columns for admin device name and event history that survives unpairing; row-level access restricted to the two linked owners.
- Screen sharing is consent-first with signaling only; actual video capture requires Android MediaProjection (browser-impossible).
- Hardware controls (torch, volume, system brightness, radio toggles) show UNSUPPORTED in browser; CLIENT-side manual settings shortcuts offered where applicable.
- No separate ADMIN/CLIENT APKs needed — one app with role selection.

## Open questions & assumptions

- Existing HTML from the user was never attached; interface was recreated from their written spec — confirm fidelity against the original file.
- User's GitHub repo and Firebase config not yet provided; may need to migrate Supabase → Firebase and generate native Android source (Gradle, manifest, Kotlin WebView + native bridge) later.
- Physical two-phone testing has not been performed; untested behaviors include real camera scanning across devices and heartbeat reliability on mobile networks.
- Whether the user wants the complete Android native source project generated next.
- Battery/network status relies on browser Web APIs (limited granularity); native layer would improve accuracy.