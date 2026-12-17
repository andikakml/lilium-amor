<div align="center">

# Lilium Amor

### A 3D Blue & White Oriental Lily Sculpted Entirely from “I Love You” in 681 World Languages

[![Live Demo](https://img.shields.io/badge/Live%20Demo-lilium--amor.vercel.app-1d56c4?style=for-the-badge&logo=vercel&logoColor=white)](https://lilium-amor.vercel.app)
[![Three.js](https://img.shields.io/badge/Three.js-0.170-000000?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Vite](https://img.shields.io/badge/Vite-6.x-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Languages](https://img.shields.io/badge/Languages-681-38bdf8?style=for-the-badge)](./src/languages.js)

<br />

**[Explore Live Demo → https://lilium-amor.vercel.app](https://lilium-amor.vercel.app)**

</div>

---

## Overview

**Lilium Amor** is an interactive 3D WebGL botanical art experience built with **Three.js** and **Vite**. Rather than placing text onto a solid flower model, every part of the 3D blue-and-white Oriental Lily—its six recurved petals, central pistil, six delicate stamens, midnight-indigo anthers, slender S-curved stem, and six spiraling lanceolate leaves—is **woven entirely out of 681 distinct ways to say *"I love you"* across the world's languages and regional dialects**.

Multi-layered, zero-background transparent typography canvases give the petals their velvety solidity, creamy snow-white borders, feathered cerulean-cobalt longitudinal brush streaks, and subtle throat speckles purely through densely interlocked lettering.

---

## Key Features

- **681 Unique World Languages & Dialects**  
  Curated phrases in native scripts (Latin, Hanzi, Kanji/Kana, Hangul, Arabic, Devanagari, Tamil, Telugu, Thai, Khmer, Cyrillic, Greek, Hebrew, Ethiopic, Cherokee, Inuktitut, and more) with transliterations and regional metadata spanning Nusantara, Southeast Asia, East & South Asia, the Middle East, the Caucasus, Central Asia, Siberia, Europe, Africa, the Americas, the Arctic, the Caribbean, and Oceania.
- **100% Pure-Typography 3D Sculpture**  
  Four interlocked transparent typography layers per petal—dense micro-weave, radiating longitudinal vein calligraphy, crisp readable hero rows, and double-pass snow-white rim lettering—mapped onto proportional-UV parametric lily geometry for zero letter distortion from throat to pointed tip.
- **Fully Interactive — Every Part Clickable**  
  Pixel-accurate UV raycasting across all **6 petals, 6 leaves, stem, pistil, 6 stamens, and anthers**. Hover or tap any phrase to inspect its language, pronunciation, and region, or click to trigger smooth **spotlight dimming**, a glowing **3D callout pill + pulsing beacon**, and an automated camera fly-to.
- **Instant Multilingual Search**  
  Search any of the 681 languages by name, native phrase, romanization, or region to locate its clearest placement on the bloom and fly the camera directly to it.
- **Smooth Desktop & Mobile Navigation**  
  Custom inertia-driven vertical and horizontal scroll exploration on desktop, paired with native 1-finger 360° orbit and 2-finger pinch-to-zoom & pan on mobile devices, plus adaptive portrait camera framing.
- **HD Retina Rendering & Real-Time 0–100% Loader**  
  4× MSAA multisampled `WebGLRenderTarget` with tuned `UnrealBloomPass` and 16× anisotropic texture filtering, bootstrapped through a time-sliced asynchronous loader with a silky 60 FPS `0%–100%` progress ring.

---

## Controls

### Desktop

| Action | Control |
| --- | --- |
| **Orbit 360°** | Left-click + Drag |
| **Pan Position** | Right-click + Drag |
| **Vertical / Horizontal Glide** | Mouse Wheel / Trackpad Scroll (`↕` / `↔`), `Shift + Scroll`, or Arrow Keys (`← → ↑ ↓`) |
| **Zoom In / Out** | `Ctrl / Cmd + Scroll`, `+` / `-` keys, toolbar buttons, or switch to `Scroll: Zoom` mode |
| **Inspect & Focus Phrase** | Hover to preview · Click any word on petals, leaves, stem, or stamens |
| **Exit Focus / Reset View** | `Esc` or `✕` to close spotlight · `R` or `Reset` button to restore default view |

### Mobile & Touch

| Action | Gesture |
| --- | --- |
| **Orbit 360°** | 1-finger drag |
| **Zoom & Pan** | 2-finger pinch & drag |
| **Inspect & Focus Phrase** | Tap any word on the petals, leaves, stem, or stamens |
| **Search Language** | Tap the search icon in the top-right corner |

---

## Tech Stack

- **[Three.js](https://threejs.org/)** — 3D WebGL scene, custom parametric `BufferGeometry`, `OrbitControls`, `EffectComposer`, and `UnrealBloomPass`
- **[Vite](https://vitejs.dev/)** — Fast development server and optimized production bundling
- **HTML5 Canvas 2D API** — Procedural high-DPI transparent multilingual typography textures and UV hitbox indexing
- **Vanilla JavaScript (ES Modules) & Modern CSS** — Lightweight, zero-framework glassmorphic HUD with safe-area mobile support

---

## Project Structure

```text
lilium-amor/
├── index.html              # App shell, minimal 0–100% loader, search & controls HUD
├── package.json            # Dependencies and Vite build scripts
├── .gitignore
└── src/
    ├── main.js             # Three.js scene, async loader, raycasting, spotlight & scroll engine
    ├── lilyGeometry.js     # Parametric 3D Oriental Lily petal, leaf, stem & proportional-UV geometry
    ├── textTexture.js      # Multi-layer pure-typography canvas generator & UV hitbox recorder
    ├── languages.js        # Curated dataset of 681 "I love you" phrases worldwide
    └── style.css           # Glassmorphic UI, responsive mobile layout & loading ring styles
```

---

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or higher
- npm v9 or higher

### Installation & Local Development

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/lilium-amor.git
cd lilium-amor

# 2. Install dependencies
npm install

# 3. Start the Vite development server
npm run dev
```

Open `http://localhost:5173` in your browser to explore locally.

### Production Build

```bash
# Build optimized production assets into dist/
npm run build

# Preview the production build locally
npm run preview
```

---

## Deployment

This project is deployed on **[Vercel](https://vercel.com)** with zero extra configuration:

- **Framework Preset:** `Vite`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

Live deployment: **[https://lilium-amor.vercel.app](https://lilium-amor.vercel.app)**

---

<div align="center">

Crafted with love in **681 languages**

</div>
