---
name: ove-papercut
description: Create layered 3D construction papercraft explainer reels, tactile paper cutouts, stop-motion card flips, and paper diorama videos in MotionRender (motionrender). Inspired by 0xS4N4TG/papercut-explainer.
---

# Layered Papercut Explainer Reels

Inspired by [`0xS4N4TG/papercut-explainer`](https://github.com/0xS4N4TG/papercut-explainer), this skill enables autonomous AI coding agents to create vertical 3D construction papercraft explainer reels (25–30s or short 5–10s visual hooks).

---

## 1. Physical Papercraft Aesthetics

1. **Elevation via Realistic Drop Shadows**:
   Physical depth comes from stacked pieces whose shadows get smaller and lighter towards the front (CSS `boxShadow` on an element, `filter: drop-shadow(...)` on an SVG shape):
   - **Backing Plate** (furthest away): `boxShadow: '10px 22px 38px rgba(0,0,0,0.28)'`
   - **Front Card** (closer): `boxShadow: '6px 14px 24px rgba(0,0,0,0.18)'`
   - **Hero Cutout / Pin** (top): `boxShadow: '4px 8px 16px rgba(0,0,0,0.22)'`
2. **Cardstock Colors & Film Grain**:
   - Backgrounds use matte cardstock tones (`#e2ded4`, `#f5f0e1`, terracotta `#ea580c`, slate navy `#0f172a`).
   - Give the card a fine, still paper texture: a faint SVG `feTurbulence` with a fixed `seed`, over the colour.
3. **Paper Tape & Accents**:
   - Strips of masking tape (`rgba(245, 235, 215, 0.85)`) pinned at slight dynamic angles (`rotate(-16deg)`).
4. **Paper Physics & Easing**:
   - Card drops and slides overshoot a little: `springValue({ frame, preset: 'bouncy' })`. For a stop-motion feel, step the frame (`Math.floor(frame / 3) * 3`) and leave motion blur off.
   - Synchronized tactile audio effects: `sfx:thump` when paper lands, `sfx:pop` on cutout reveal, `sfx:tick` on tag snap.

---

## 2. Multi-Scene Explainer Structure

A 25–30 second papercut explainer naturally divides into 3 to 5 paper beats:
- **Scene 1 (The Hook, 0–5s)**: A bold question or paradox set over a dramatic paper diorama.
- **Scene 2 (The Mechanism, 5–15s)**: Stacked cards slide in, peeling back layers of the problem.
- **Scene 3 (The Data / Metric, 15–22s)**: Giant cutout numbers (e.g. `3X`, `84%`) pinned to a cardstock backing. Use only figures the user gave or a source you can name.
- **Scene 4 (The Call to Action, 22–30s)**: High-contrast paper tape tag with the takeaway and brand card.

---

## 3. Quick Commands

### Initialize a Full Papercut Explainer Project:
```bash
mr init my-papercut
cd my-papercut
mr dev video.tsx
```

### Automated Review & Safe-Zone Assertions:
```bash
mr review video.tsx --show-safe-zones --output review.png
```

