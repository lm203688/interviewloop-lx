# InterviewLoop — Microsoft Store Metadata (EN)

> All user-visible store copy is English. Product name: **InterviewLoop**. Publisher: **LxStudio**.

## Identity

| Field | Value |
|---|---|
| Product name | InterviewLoop — Local AI mock interview practice |
| Publisher | LxStudio |
| Category | Productivity |
| Age rating | Everyone (E) — no adult content, no data collection beyond local processing |
| Primary language | English (United States) |
| Price tier | Free with optional one-time Pro upgrade ($19 one-time) via Paddle (out-of-band) |

## PWABuilder inputs

| Field | Value |
|---|---|
| App URL | https://lm203688.github.io/interviewloop-lx/ |
| Web manifest URL | https://lm203688.github.io/interviewloop-lx/manifest.webmanifest |
| Package name | com.lxstudio.interviewloop |
| Publisher display name | LxStudio |
| Support URL | https://lm203688.github.io/interviewloop-lx/ |

## Short description (32 chars, limit 100)

> Local AI mock interview practice

## Long description

Practice job interviews locally. Paste a job description, generate behavioral and technical questions with your own Gemini key, answer in text, get scored feedback, and review weak answers with spaced repetition. No servers, no accounts, no telemetry.

**Everything is stored on your device.** No servers, no accounts, no telemetry. AI features use your own key (Google Gemini); requests go directly from your app to that provider — we are not in the middle.

**Free** — no account, no sign-up:
- Manual question bank (up to 10/month) + AI generation & grading (up to 20/month)
- up to 20 AI generations per month

**Pro (one-time, via Paddle)**: Everything in Free, no monthly limits ($19 once).

**FAQ**

- **Where is my data stored?** On your device in IndexedDB. Nothing is uploaded.
- **Does it use AI?** Yes — question generation and grading with your own Gemini key. Requests go directly from your browser to Google; we are not in the middle.
- **Is there a free version?** Yes — manual question bank (up to 10/month) and AI generation & grading (up to 20/month) are free. Pro removes the limits.
- **What does Pro cost?** $19 one-time, no subscription.

## Keywords (8)

interview practice, mock interview, job interview, behavioral questions, technical questions, local, offline, privacy

## Screenshots (1920×1080, English captions — CAPTURE ON A REAL DEVICE BEFORE SUBMITTING)

| File | Caption |
|---|---|
| `screenshots/01-shot1.png` | JD-customized question generation: paste a job description and get behavioral + technical questions |
| `screenshots/02-shot2.png` | Text answer practice with AI grading by dimension (clarity, structure, relevance, depth) |
| `screenshots/03-shot3.png` | Scored feedback with strengths and improvements |
| `screenshots/04-shot4.png` | Weak-answer spaced repetition (SRS) — review what needs work, on a schedule |
| `screenshots/05-shot5.png` | Manual question bank + CSV / JSON export in clean columns |

## Icons

- 44×44 (store), 50×50, 120×120, 192×192, 512×512 (repo `icons/`, all generated at assembly).
- Design: product icon glyph, no text.

## Legal / privacy URLs (live)

- Privacy policy: https://lm203688.github.io/interviewloop-lx/pages/privacy.html
- Terms of service: https://lm203688.github.io/interviewloop-lx/pages/terms.html
- Refund policy: https://lm203688.github.io/interviewloop-lx/pages/refund.html

## Release notes

v1.0.0 initial release.

## Open item — out-of-band Paddle (O3)

The Pro upgrade is purchased through **Paddle** (out-of-band checkout), not Microsoft IAP. This path is validated live on PicPress Pro and TextLoom (both MSIX + out-of-band Paddle). If certification flags in-app payments, submit the free-tier store build and keep the PWA (with Paddle Pro) as the full version.
