# Media and Communication Science Day Photo Booth (v2.0 — Fixed & Rebuilt)

Gesture-controlled camera + mid-air neon drawing booth for **Media and Communication Club**, University Center El Bayadh.

## Stack
- Vite 7 + React 19 + Tailwind CSS v4
- MediaPipe Hands `0.4.1675469240` **self-hosted** in `public/mediapipe/hands/` (lazy-loaded only when entering the camera booth; zero CDN calls)
- Optional Supabase Storage sharing + real QR codes (`qrcode.react`, `@supabase/supabase-js` loaded dynamically only when configured)

## Quick start
```bash
npm install       # also syncs MediaPipe runtime files into public/mediapipe/hands/
npm run dev       # http://localhost:5173 (camera works on localhost or HTTPS)
npm run build     # syncs MediaPipe + builds dist/
npm run preview
```

## Optional: real QR photo sharing (Supabase)
Without Supabase, the booth is 100% local and shows **Download / Web Share / Print** (no fake QR codes).

To enable real QR codes that visitors can scan on their phones:
1. Create a new Supabase project for Media and Communication Club.
2. Run [`supabase-setup.sql`](./supabase-setup.sql) in the Supabase SQL Editor (creates public bucket `qc-photos` + `photo_shares` table with RLS policies).
3. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (also set them in Netlify → Site configuration → Environment variables).
4. Rebuild/redeploy. Each captured photo uploads to Storage and generates a working QR pointing to `https://<your-site>/photo/<uuid>`.

## Controls
| Mode | Hand gesture | Mouse / Touch equivalent |
|---|---|---|
| Camera | 👍 Thumbs up → 3s countdown capture | Shutter button |
| Camera | ✌️ V-sign → next filter; 🖐️ fast open-hand swipe → cycle filter | Filter buttons |
| Both | Hold index over `CAM` / `ART` circle (650ms) | Click `CAM` / `ART` circle or sidebar tabs |
| Creative | ☝️ Index up → draw in air | Drag with Draw tool selected (5 brush colors) |
| Creative | 🤏 Pinch / ✊ Fist → grab & move drawing | Select Move tool and drag a stroke |
| Creative | 🖐️ Open hand → clear canvas | Trash button |

## Key fixes vs the original
- Dark foreground tokens on `:root` (fixes black-on-dark headings).
- Full AR/EN strings + dynamic `<html lang>` / `dir`, self-hosted Cairo Arabic font.
- Scale-invariant gesture classifier (pinch checked before fist, thumbs-up reachable).
- Clean offscreen capture: exported JPEG has **no hand skeleton, cursor or CAM/ART buttons** burned in — only filtered photo + drawings + branded footer.
- GPU-accelerated `ctx.filter` effects instead of per-frame 921,600-pixel JS loops; 640×360 downscaled MediaPipe input with backpressure guard.
- Camera permission/device error states with Retry & Touch Mode; countdown cancels on Exit/Retake/unmount; hand-loss resets all latches; real FPS + inference telemetry; streams and WASM closed on exit.

## Live URL (v2.1.0 — Unslop-treated)

- **Vercel production:** https://qc-photobooth.vercel.app
- **UI/UX audit:** Treated with [`erkamyaman/unslop-anything`](https://github.com/erkamyaman/unslop-anything) v3.3.1 — **0 detector findings** (`.unslop-anything/chart.md` + `.unslop-anything/visits/`).
- **Vercel public access:** In Vercel → Project → Settings → Deployment Protection → set **Vercel Authentication** to **Disabled** so exhibition visitors don't hit a Vercel SSO screen.
