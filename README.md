# Lay's — Crunch Lab (Concept)

[![Live on Netlify](https://img.shields.io/badge/Live%20Demo-Netlify-00C7B7?style=for-the-badge&logo=netlify&logoColor=white)](https://phenomenal-monstera-b4d5dc.netlify.app/)
[![Supabase](https://img.shields.io/badge/Database-Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![GSAP](https://img.shields.io/badge/Animation-GSAP%203.12-88CE02?style=for-the-badge&logo=greensock&logoColor=white)](https://gsap.com/)

An interactive, scroll-driven snack showcase and custom 3-pack builder built with vanilla **HTML, CSS, JavaScript**, **GSAP + ScrollTrigger**, **Web Audio API**, and **Supabase** — featuring dynamic flavor-reactive theming, animated concentric backgrounds, custom bag artwork, and a full concept checkout with live order tracking.

> **Live Demo:** https://phenomenal-monstera-b4d5dc.netlify.app/

---

## Key Features

- **3D Flavor Carousel (`#hero`):** Browse 8 Lay's flavors with drag/swipe, arrow controls, 1-minute autoplay, click-to-focus, and smooth theme transitions (`--bg`, `--deep`, `--ink`, `--glow`).
- **Animated Atmosphere:** Breathing concentric rings (`ringsBreathe`), expanding glow ripples (`rippleOut`), floating orbs & chips, and cursor parallax.
- **Inside the Bag (`#story`):** Interactive 4-chapter product breakdown (`01`–`04`) with animated hotspots and a bag showcase that cycles through all 8 flavors.
- **Grab a Bag (`#wall`):** 3D cursor-tilting flavor cards with floating bag animations, elastic poke bounce, and quick-add `+` buttons.
- **Build Your 3-Pack (`#buildbox`):** Mix and match any 3 bags—including multiple packets of the same flavor—with live quantity badges (`1`, `2`, `3`) and slot-level removal.
- **The Rack (`#rack`):** Horizontal drag-to-scroll hanging bag rail with a synchronized scrubber bar and `Taste it →` jump action.
- **Interactive Basket Drawer & Checkout:**
  - Grouped item summary with bag thumbnails and `−` / `+` quantity controls.
  - Order options (`Standard Delivery (Free)`, `Express Crunch`, `Store Pickup`), recipient name, and notes.
  - Payment method selector (`UPI / Instant Pay` with an inline **SVG UPI QR Code**, `Credit / Debit Card`, `Cash on Delivery`, `Concept Wallet`).
  - Live **4-Step Order Tracker** (`Order Confirmed` → `Packing Your Chips` → `Out for Delivery` / `Ready for Pickup` → `Delivered`).
- **Synthesized Web Audio:** Procedural crunch and click sound effects with a navbar `Sound: On / Off` toggle.
- **Supabase Persistence:** Saves placed orders, real-time order status updates, and **First Dibs** email signups to PostgreSQL.

---

## Flavor Lineup

| # | Flavor | Theme Accent | Asset |
|---|---|---|---|
| 01 | Classic | `#e8b33d` (Golden Yellow) | `images/classic.jpg` |
| 02 | Sour Cream & Onion | `#3fa66b` (Emerald Green) | `images/socr.jpg` |
| 03 | Smokehouse BBQ | `#c15c2e` (Smoky Amber) | `images/bbq.jpg` |
| 04 | Salt & Vinegar | `#2e7fd1` (Cobalt Blue) | `images/sv.jpg` |
| 05 | Inferno Red | `#e23138` (Crimson Red) | `images/hot.jpg` |
| 06 | Cheddar & Sour Cream | `#e07b2e` (Cheddar Orange) | `images/cheddar.jpg` |
| 07 | Garden Medley | `#8f5bc9` (Royal Purple) | `images/garden.jpg` |
| 08 | Honey Chili Heat | `#b23347` (Deep Burgundy) | `images/honey.jpg` |

---

## Tech Stack

- **Frontend:** Vanilla HTML5, CSS3, ES6+ JavaScript (zero build step)
- **Animations:** [GSAP 3.12.5](https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js) & ScrollTrigger
- **Audio:** Browser Web Audio API (no external audio files)
- **Backend / Database:** [Supabase JS v2](https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2) (PostgreSQL + Row Level Security)
- **Hosting:** Netlify

---

## Project Structure

```text
lays app/
├── index.html             # Complete single-page application (UI, animations, audio, Supabase)
├── supabase_schema.sql    # PostgreSQL tables (orders, signups) & RLS policies
├── README.md              # Project documentation & screenshots
├── images/                # Lay's logo & 8 custom flavor bag images
│   ├── logo.jpg
│   ├── classic.jpg
│   ├── socr.jpg
│   ├── bbq.jpg
│   ├── sv.jpg
│   ├── hot.jpg
│   ├── cheddar.jpg
│   ├── garden.jpg
│   └── honey.jpg
├── screenshots/           # UI preview screenshots
└── deploy/                # Clean static bundle ready for Netlify drag-and-drop
```

---

## Setup & Deployment

### 1. Run Locally
Serve the folder with any static HTTP server:
```bash
python -m http.server 8080
```
Then open `http://localhost:8080/` in your browser.

### 2. Supabase Database Setup
1. Create a project in [Supabase](https://supabase.com/dashboard).
2. Open the **SQL Editor** and run [`supabase_schema.sql`](supabase_schema.sql) to create `public.orders` and `public.signups` with RLS policies.
3. In **Project Settings → API**, copy your **Project URL** and **anon public key** into `index.html`:
   ```js
   const SUPABASE_URL = window.SUPABASE_URL || 'https://YOUR_PROJECT_ID.supabase.co';
   const SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY || 'YOUR_SUPABASE_ANON_KEY';
   ```

### 3. Deploy to Netlify
Drag and drop the `deploy/` folder (containing `index.html` and `images/`) onto [app.netlify.com](https://app.netlify.com), or deploy via Netlify CLI:
```bash
netlify deploy --prod --dir=deploy
```

---

## Screenshots

| Hero Carousel | Inside the Bag |
|---|---|
| ![Hero Carousel](screenshots/01-hero-carousel.jpg) | ![Inside the Bag](screenshots/02-inside-story.jpg) |

| Grab a Bag | Build Your 3-Pack |
|---|---|
| ![Grab a Bag](screenshots/03-grab-a-bag.jpg) | ![Build Your 3-Pack](screenshots/04-build-3-pack.jpg) |

| Pick Your Crunch | First Dibs |
|---|---|
| ![Pick Your Crunch](screenshots/05-pick-your-crunch.jpg) | ![First Dibs](screenshots/06-first-dibs.jpg) |

---

*Concept project for interactive UI/UX exploration — not an official Lay's product.*
