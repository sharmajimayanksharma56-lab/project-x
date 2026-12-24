# Project memory

## Product intent & audience

- **PROJECT X-CORE**: two-phone device-management system where an ADMIN phone monitors and controls a linked CLIENT phone.
- Core flows: role selection (ADMIN/CLIENT) → real QR/6-digit pairing with CLIENT approval → live device dashboard (battery, network, online status) → control panel (brightness, volume, flashlight, Wi-Fi, Bluetooth, hotspot, screen share) → unpair/revocation.
- Strict honesty policy: no fake data, no simulated success, no decorative QR codes, no silent permission bypass. Unsupported features labeled UNSUPPORTED or NEEDS CLIENT APPROVAL.
- End goal is a native Android APK; workspace can't build one, so web/PWA ships first with explicit list of native-only work (user accepted).

## Brand personality & voice

- Honest, precise, transparency-first; never overstate completion.
- Consistent status vocabulary: WAITING FOR CLIENT, CONNECTED (only after confirmed approval), OFFLINE, LAST SEEN, UNSUPPORTED, NEEDS CLIENT APPROVAL.
- Tagline: "CONTROL YOUR UNIVERSE".

## Visual design & UX direction

- Dark sci-fi aesthetic: navy/black backgrounds, cyan glow accents, "X orb" logo element.
- Preserved original design language: pairing modal, device cards, sliders, glowing buttons.
- Vite + React, Tailwind, lucide-react icons, `@/` alias (per `.bolt/prompt`).
- UX patterns: 10-minute pairing countdown with refresh/cancel; explicit Approve/Reject screen on CLIENT; visible sharing banner with Stop Sharing on both sides; control panel waits for CLIENT-reported results before showing success/failure.
- Distinct, accurate error messages for expired / used / invalid pairing codes.

## Decisions, constraints & rationale

- **Supabase** (not Firebase) as backend: auth, pairing requests, linked devices, live status (~15s heartbeats), commands, action results, event history.
- Pairing robustness fixes: expiry judged by database clock (not each phone's clock); atomic approve/reject preserving mandatory CLIENT approval and access controls; ADMIN polls DB as websocket fallback.
- QR encodes pairing link/token only — never credentials; codes are single-use and expire. Leftover test pairing codes are cleaned from DB before user testing.
- QR link host caveat: ADMIN QR URL derives from the ADMIN browser's address bar; on two physical phones the CLIENT must be able to reach that URL (published URL or same-network dev URL) — otherwise use the 6-digit code fallback.
- Web/PWA chosen because the workspace can't compile APKs or access GitHub; user informed explicitly.
- Schema has additive columns for admin device name and event history surviving unpair; row-level access restricted to the two linked owners.
- Screen share is consent-first signaling only; real capture needs Android MediaProjection (browser-impossible).
- Hardware controls (torch, volume, system brightness, radio toggles) show UNSUPPORTED in browser; manual settings shortcuts offered where applicable.
- One app with role selection — no separate ADMIN/CLIENT builds.

## Open questions & assumptions

- Original HTML from user never attached; UI recreated from written spec — fidelity unconfirmed.
- User's GitHub repo and Firebase config not provided; possible future Supabase → Firebase migration and native Android source generation (Gradle, manifest, Kotlin WebView + bridge).
- Physical two-phone testing still pending: real camera QR scanning across devices, QR link reachability, heartbeat reliability on mobile networks.
- Whether user wants full native Android source generated next.
- Battery/network status relies on browser Web APIs (limited granularity); native layer would improve accuracy.
- Current state: app builds cleanly and is ready for user's manual two-phone pairing test in Preview; no publish/deploy yet per user instruction.