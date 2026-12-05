# Chart

Stack: React 19 + Vite 7 + Tailwind CSS v4 + framer-motion + lucide-react
Platforms: web (desktop kiosk/laptop + mobile touch)
Visits: on

## Top tasks
1. Take a Science Day photo (or air-draw) using hand gestures, mouse, or touch; download/print/share it.

## Users and context
Walk-up exhibition visitors standing in front of a webcam, plus phone users in Touch Mode; EN/AR toggle.

## Brand
- Color: Club purple `#9333ea` primary action (lightened to `#c084fc`/`#d8b4fe` when used as text on dark for contrast), zinc-950/900 surfaces, cyan `#00ffff` air-draw ink.
- Type: Space Grotesk 700 (display), Inter 400/600 (UI), Cairo 400/600/700 (Arabic).
- Keep: Blur material ONLY on the floating status pill over live video; cyan neon glow ONLY on air-drawn canvas ink; dark purple gradient ONLY as the exported photo backdrop in camera-less Touch Mode.
- Style: none (Media and Communication Club exhibition brand, light Unslop treatment 2026-12-04)

## Accepted
- slop-gradient on touch-mode canvas photo backdrop (2 canvas calls); glow-shadow on canvas air-draw ink (2 lines); status-dot on live hand-detected indicator (always paired with text + shape change); icon-tile false positive on mute button.

## Off limits
- Game rules, scoring/XP formulas, gesture classification thresholds, MediaPipe pipeline, and bilingual question bank: functional behavior must not change during UI treatment.
