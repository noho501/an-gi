# Ăn Gì? 🍜

> **Ăn Gì?** is a mobile-first, Tinder-style food picker web app that helps you decide what to eat in under 10 seconds — all in Vietnamese.

[![PWA Ready](https://img.shields.io/badge/PWA-Ready-5a67d8?style=flat-square)](https://web.dev/progressive-web-apps/)
[![No Build Step](https://img.shields.io/badge/Build%20Step-None-38a169?style=flat-square)](.)

---

## ✨ Features

| Feature | Details |
|---|---|
| 🕐 Meal-period aware | Auto-detects Bữa sáng / Bữa trưa / Bữa tối / Ăn khuya (with manual switcher) and prioritizes dishes matching the active meal period |
| 🍚 4 food categories | Ăn no · Ăn nhẹ · Ăn vặt · Đồ uống (413 curated Vietnamese dishes) |
| ⚡ Fast 1-step filter | Quick subcategory question per category (auto-advances on tap) |
| 👆 Tinder-style swipe | Swipe right to **CHỐT 👍** (confirm dish), swipe left to **BỎ QUA ✕** (next dish), with live visual hints & keyboard arrows |
| 🤖 Food Buddy reactions | Context-aware Vietnamese emoji & witty messages reacting to search results, remaining cards, and selected dish |
| 🗂 Reusable stack & history | Reused 3-card DOM stack, anti-repeat reshuffle (`excludeIds`), persistent viewed history with clear action |
| 🌙 Dark / Light mode | Follows system preference, manually toggleable & saved in `localStorage` |
| ♿ Accessible & responsive | Fluid mobile-first layout (`320px` to `440px+`), safe-area support, ARIA live regions, reduced-motion support |
| 📱 Offline-capable PWA | Relative `manifest.json` (`./`), SVG icon, and static Service Worker (`sw.js`) |
| 🚀 No build step | Plain HTML5 + CSS3 + Vanilla JS ES6 modules |

---

## 📁 Folder Structure

```text
/
├── index.html                  ← Single-page application shell (6 screens + confirm popup)
├── manifest.json               ← PWA manifest (subpath-safe with "./")
├── sw.js                       ← Cache-first Service Worker for offline shell
├── README.md
├── .gitignore
│
├── assets/
│   └── logo.svg                ← App icon (SVG, works as favicon & PWA icon)
│
├── css/
│   └── style.css               ← Fluid responsive styles (glassmorphism, dark mode, animations)
│
├── js/
│   ├── app.js                  ← Main orchestrator, screen routing, deck & event handlers
│   ├── foodData.js             ← 413 curated Vietnamese food & drink items (API-ready)
│   ├── mealPeriods.js          ← 4 meal periods & automatic time detection
│   ├── filter.js               ← Category question config & filter adapter
│   ├── recommendationEngine.js ← Tag matching, meal-period prioritization & scoring engine
│   ├── foodVisuals.js          ← Dynamic SVG illustration generator + HTML escaper
│   ├── tinder.js               ← Pointer/touch swipe mechanics with adaptive threshold
│   ├── ReactionEngine.js       ← Anti-repeat Food Buddy reaction engine
│   ├── reactionData.js         ← Emoji & Vietnamese message packs (9 states)
│   └── storage.js              ← LocalStorage persistence layer
│
└── scripts/
    └── validate-data.mjs       ← Zero-dependency dataset & recommendation engine check
```

---

## 🚀 How to Run Locally

No build step required. Just serve the files over HTTP:

```bash
# Option A – Python (built-in)
python3 -m http.server 8080
# then open http://localhost:8080

# Option B – Node.js npx
npx serve .
# then open the URL printed in the terminal

# Option C – VS Code
# Install the "Live Server" extension, right-click index.html → Open with Live Server
```

> ⚠️ ES6 modules require an HTTP server. Opening `index.html` directly as a `file://` URL will not work in most browsers.

### Validate Data & Filtering Logic

```bash
node scripts/validate-data.mjs
```

---

## 🌐 Deploy on GitHub Pages

1. Push the repository to GitHub.
2. Go to **Settings → Pages**.
3. Under *Branch*, select `master` (or `main`) and `/ (root)`.
4. Click **Save**.
5. Your app will be live at `https://<username>.github.io/<repo-name>/` in ~60 seconds.

No CI/CD or build pipeline is needed.

---

## 🔌 Replacing Local Food Data with an API

All food data is isolated in `js/foodData.js`. The module exports both a static array **and** an async getter:

```js
// js/foodData.js (current)
export const foods = [ /* ... */ ];

export async function getFoods() {
  return Promise.resolve(foods);   // ← swap this
}
```

To connect a real API, replace `getFoods` with a `fetch` call:

```js
export async function getFoods() {
  const res = await fetch('https://api.example.com/foods');
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}
```

`app.js` already calls `await getFoods()` inside a `try/catch` on startup with retry support and HTML escaping.

---

## 🛠 Tech Stack

- **HTML5** – Semantic markup, ARIA accessibility
- **CSS3** – Fluid `clamp()` design tokens, glassmorphism, `@media`, `@keyframes`
- **Vanilla JS (ES6 Modules)** – No framework, no bundler
- **LocalStorage & Service Worker** – Theme/history persistence & offline app shell

---

## 📄 License

MIT © 2025 noho501
