# LIFEPACS — Reformulação Visual, Logo e Polimento Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the LIFEPACS visual identity with a new PACS + Vital Pulse logo, replace "Foco & Rotina" / "R3" with "LIFEPACS • Central de Vida", rename the 4th tab to "Saúde", overhaul the header with a unified segmented-pill navigation bar, polish the remaining UI, and publish the updated PWA to GitHub Pages.

**Architecture:** All UI lives in a single static `index.html` using Tailwind CDN + custom CSS, paired with `manifest.webmanifest`, `sw.js`, and rasterized PWA icons in `icons/`. We generate crisp SVG and PNG icons with the new PACS gantry + vital pulse emblem, overhaul `<header>` and `switchMainTab()` in `index.html`, apply global CSS polish (`Plus Jakarta Sans`, `tabular-nums`, `color-scheme: dark`, refined `.glass-card`), and bump PWA cache versions (`v4`) while keeping Firebase's internal `appId = 'produtividade-r3'` untouched.

**Tech Stack:** HTML5, Tailwind CSS (CDN), Vanilla JavaScript, FontAwesome 6 Free, Chart.js, SVG, PowerShell `.NET System.Drawing` (PNG generation), Service Worker / Web App Manifest, GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-15-lifepacs-rebrand-design.md`

## Global Constraints

- Brand name: `LIFEPACS` (`LIFE` in crisp white + `PACS` in cyan accent); subtitle: `Central de Vida`.
- Zero visible allusions to `R3` or `Foco & Rotina` anywhere in the UI, `<title>`, manifest, backup filename, or icons.
- Preserve internal Firebase Firestore key `const appId = typeof __app_id !== 'undefined' ? __app_id : 'produtividade-r3';` verbatim so existing cloud data is never lost.
- Preserve internal DOM IDs and state keys (`view-gym`, `nav-tab-gym`, `appState.gym`, `cloud-dot-desktop`, `cloud-dot-mobile`, `cloud-status-label`, `pwa-install-btn-desktop`, `pwa-install-btn-mobile`, `current-date-label`).
- Keep 4th tab display label as `Saúde` (replacing `Academia & Bem-Estar`).
- Keep PWA manifest isolation intact (`id: "/LIFEPACS/"`, `start_url: "/LIFEPACS/"`, `scope: "/LIFEPACS/"`) and SW cache cleanup restricted to `lifepacs-cache-*` so `RadRef` on the same origin is never affected.
- Only use FontAwesome 6 Free icon classes.

## Review Focus

- **Firestore data continuity:** Changing visible `R3` copy must never alter `appId = 'produtividade-r3'` or `localStorage` keys — verify via automated grep check in Task 2.
- **Tab switching class drift:** `switchMainTab(tabId)` overwrites `btn.className` dynamically at runtime — active/inactive classes in `switchMainTab` MUST match the new segmented-pill HTML classes in `<nav>`, verified in Task 2.
- **Mobile & Desktop header layout + PWA install button visibility:** Both `#pwa-install-btn-desktop` and `#pwa-install-btn-mobile`, plus `#cloud-dot-*` and `#cloud-status-label`, must remain present and properly styled inside the redesigned header.
- **PWA icon & cache refresh:** Old browsers keep `manifest.webmanifest?v=3` and `lifepacs-cache-v3` cached; bumping to `?v=4`, `lifepacs-cache-v4`, and `?v=4` on icon links ensures installed apps refresh to the new logo.
- **RadRef coexistence:** `manifest.webmanifest` must keep `id`, `start_url`, `scope` set to `/LIFEPACS/`, and `sw.js` must only prune `lifepacs-cache-*` caches.

---

### Task 1: Novo Logotipo SVG & Ícones PWA (`PACS + Pulso Vital`)

**Files:**
- Modify: `icons/icon.svg`
- Modify: `icons/icon-192.png`
- Modify: `icons/icon-512.png`
- Modify: `icons/icon-maskable-192.png`
- Modify: `icons/icon-maskable-512.png`
- Modify: `icons/apple-touch-icon.png`

**Interfaces:**
- Produces: Vector logo `icons/icon.svg` and raster PNG icons (`192`, `512`, `maskable-192`, `maskable-512`, `apple-touch-icon` 180px) featuring the dark carbon squircle (`#0c1220 → #060a12`), segmented PACS gantry ring with 4 cardinal caliper ticks, and glowing cyan-to-blue vital pulse waveform (`#22d3ee → #3b82f6`) with focal point — zero "R3" text.

- [ ] **Step 1: Author `icons/icon.svg`**
  Replace `icons/icon.svg` with the clean 512×512 SVG of the PACS gantry ring + cardinal ticks + vital pulse waveform + subtle cyan focal dot.

- [ ] **Step 2: Generate all 5 PNG icons via `.NET System.Drawing` script**
  Write a scratch PowerShell script rendering the exact same geometry (squircle for standard icons, full-bleed square with safe-zone padding for maskable & `apple-touch-icon.png`) at 192px, 512px, and 180px.

- [ ] **Step 3: Visually inspect generated PNGs**
  Open `icons/icon-512.png` and `icons/icon-maskable-512.png` with `read_file` to verify anti-aliasing, centering, safe-zone margin, and visual distinction from RadRef.

- [ ] **Step 4: Verify no R3 text in SVG and all PNGs exist**
  Run: `node -e "const fs=require('fs'); const svg=fs.readFileSync('icons/icon.svg','utf8'); if(/R3/i.test(svg)) throw new Error('R3 found'); for(const f of ['icon-192.png','icon-512.png','icon-maskable-192.png','icon-maskable-512.png','apple-touch-icon.png']){ if(fs.statSync('icons/'+f).size < 2000) throw new Error('Too small: '+f); } console.log('ICONS_OK');"`
  Expected: `ICONS_OK`

---

### Task 2: Reformulação do Cabeçalho, Identidade & Polimento Visual (`index.html`)

**Files:**
- Modify: `index.html:1-170` (`<head>`, `<style>`, `<header>`)
- Modify: `index.html:1202` (`DEFAULT_SCHEDULE` item `s4`)
- Modify: `index.html:1452-1470` (`switchMainTab`)
- Modify: `index.html:3151` (`exportBackupJSON` filename)
- Modify: `index.html:3240-3250` (compact date formatting on `DOMContentLoaded`)

**Interfaces:**
- Consumes: New logo geometry from Task 1 (inlined as crisp 38×38 `<svg>` inside `<header>`).
- Produces: Updated `index.html` with `LIFEPACS • Central de Vida`, redesigned segmented-pill header with 4 tabs (`Foco & Estudo`, `Serviços & Plantões`, `Investimentos`, `Saúde`), refined `.glass-card` and global CSS polish, and zero visible `R3` / `Foco & Rotina` text.

- [ ] **Step 1: Update `<head>` fonts, title, manifest cache-buster, and favicon links**
  Set `<title>LIFEPACS • Central de Vida</title>`, add Google Font `Plus Jakarta Sans` (600, 700, 800) in `<link>` and `tailwind.config.theme.extend.fontFamily.display`, and update manifest/icon URLs with `?v=4`.

- [ ] **Step 2: Polish global `<style>` tokens and utilities**
  Add `color-scheme: dark`, `.font-display`, `font-variant-numeric: tabular-nums` utility applied to `.font-mono` / metrics / timers, calibrated `.glass-card` surface/border/hover transition, universal `:focus-visible` cyan ring, and `.no-scrollbar` for smooth mobile nav scrolling.

- [ ] **Step 3: Redesign `<header>` (Brand + Segmented Nav + Compact Actions)**
  - Left: Inline 38×38 SVG PACS + Pulse logo, `LIFE` (white) + `PACS` (`text-cyan-400`) in `Plus Jakarta Sans` extrabold, and subtitle row `Central de Vida · <span id="current-date-label">`.
  - Center: Unified `<nav>` pill container (`bg-slate-900/90 border border-slate-800/90 p-1 rounded-2xl`) containing the 4 tabs (`Foco & Estudo`, `Serviços & Plantões`, `Investimentos`, `Saúde`) with clean active pill styling and borderless inactive tabs.
  - Right: Refined cloud status pill (`#cloud-dot-desktop`, `#cloud-status-label`), compact grouped icon buttons for Backup & Restaurar with tooltips, and `#pwa-install-btn-desktop` / `#pwa-install-btn-mobile` preserved.

- [ ] **Step 4: Sync `switchMainTab(tabId)` and remove visible `R3` copy**
  - Update `switchMainTab` active/inactive `btn.className` to match the new segmented-pill nav styles.
  - Update `DEFAULT_SCHEDULE` item `s4` title from `'Estudo R3 / Artigo da Semana'` to `'Estudo & Artigo da Semana'`.
  - Update `exportBackupJSON()` download filename to `` `backup-lifepacs-${getTodayISO()}.json` ``.
  - Format `#current-date-label` concisely (e.g., `ter, 15 dez` on compact/weekday short + day + month short) so the brand line stays crisp and single-line.
  - Keep `const appId = typeof __app_id !== 'undefined' ? __app_id : 'produtividade-r3';` unchanged.

- [ ] **Step 5: Verify JS syntax, required IDs, Firestore key continuity, and zero visible R3 leaks**
  Run: `node -e "const fs=require('fs'); const html=fs.readFileSync('index.html','utf8'); const scripts=html.match(/<script>([\s\S]*?)<\/script>/g); new Function(scripts[1].replace(/^<script>|<\/script>$/g,'')); if(!html.includes(\"'produtividade-r3'\")) throw new Error('Firestore appId missing'); if(/Foco & Rotina/i.test(html)) throw new Error('Old subtitle found'); const visibleR3 = html.replace(/'produtividade-r3'/g,'').match(/\bR3\b/g); if(visibleR3) throw new Error('Visible R3 found: '+visibleR3); for(const id of ['nav-tab-focus','nav-tab-work','nav-tab-investments','nav-tab-gym','cloud-dot-desktop','cloud-dot-mobile','cloud-status-label','pwa-install-btn-desktop','pwa-install-btn-mobile','current-date-label']){ if(!html.includes('id=\"'+id+'\"')) throw new Error('Missing id: '+id); } console.log('HTML_VERIFY_OK');"`
  Expected: `HTML_VERIFY_OK`

---

### Task 3: Atualizar Manifest PWA, Service Worker (`v4`), README & Publicar

**Files:**
- Modify: `manifest.webmanifest`
- Modify: `sw.js`
- Modify: `README.md`

**Interfaces:**
- Consumes: New icons from Task 1 and `?v=4` manifest link from Task 2.
- Produces: Live deployed GitHub Pages build at `https://radiology18.github.io/LIFEPACS/` with updated brand, icons, `Saúde` shortcut, and `lifepacs-cache-v4`.

- [ ] **Step 1: Update `manifest.webmanifest`**
  Set `name: "LIFEPACS — Central de Vida"`, update `description`, keep `id`, `start_url`, `scope` as `"/LIFEPACS/"`, append `?v=4` to icon `src` URLs (or verify relative files exist), and rename the 4th shortcut to `name: "Saúde"`, `short_name: "Saúde"`.

- [ ] **Step 2: Bump `sw.js` to `lifepacs-cache-v4`**
  Update `CACHE_NAME = 'lifepacs-cache-v4'` while preserving `CACHE_PREFIX = 'lifepacs-cache-'` isolation so `RadRef`'s cache is never touched.

- [ ] **Step 3: Update `README.md`**
  Replace `Foco & Rotina • Dashboard R3` with `LIFEPACS — Central de Vida` and `Saúde`.

- [ ] **Step 4: Run full local verification**
  Run: `node --check sw.js; node -e "const fs=require('fs'); const m=JSON.parse(fs.readFileSync('manifest.webmanifest','utf8')); if(m.id!=='/LIFEPACS/'||m.start_url!=='/LIFEPACS/'||m.scope!=='/LIFEPACS/') throw new Error('Bad manifest scope/id'); if(/R3|Foco & Rotina/i.test(JSON.stringify(m))) throw new Error('Old brand in manifest'); for(const i of m.icons){ const p=i.src.split('?')[0]; if(!fs.existsSync(p)) throw new Error('Missing icon '+p); } console.log('PWA_ALL_OK');"`
  Expected: `PWA_ALL_OK`

- [ ] **Step 5: Commit, push to `origin main`, and verify GitHub Pages build**
  Commit all changes (including spec/plan docs), push to `origin main`, and confirm `gh api repos/radiology18/LIFEPACS/pages/builds/latest` reaches `status: "built"` for the new commit SHA.
