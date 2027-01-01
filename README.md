# Perles dorées — Golden Beads

An offline Progressive Web App that adapts the Montessori **Golden Beads** material
for children aged 5–7. It is built for iPad Safari: installable to the home screen,
landscape, touch-first. TypeScript with Canvas and DOM, no framework, no backend and
no runtime dependencies.

The child's screen contains **no text**: only beads, numerals and icons. All words
live in one file (`src/i18n/strings.ts`, French (Belgium) by default, English
included). They appear only in the hidden parent menu and as accessible names for
VoiceOver.

## Pedagogy, as implemented

| Rule | How |
| --- | --- |
| Control of error is in the material | No score, stars, streaks, timers, ads or failure sounds. A wrong build simply doesn't light up. In the superposition activity, a card laid in the wrong order hides the digits under it, exactly like the paper cards. |
| Correct only in standard form | `checkBuild` returns `correct` only when the value matches **and** every column holds fewer than 10. Twelve units is never accepted as 12: the child must exchange. |
| Exchange 10 → 1 | When a column holds 10 or more, an icon-only ⇄ button appears on the border with the next column. Tapping it makes ten items fly together and become one item of the next category. |
| Exchange 1 → 10 | Drag an item from the mat onto the column to its **right**: it breaks into ten of the lower category. That column is highlighted during the drag when a break-down is possible. |
| Montessori colours | Units green, tens blue, hundreds red, thousands green, on cards, digits and column labels. |
| Concrete → abstract | Free play → build the number (cards → beads) → read the beads (beads → cards) → card superposition (cards only). One difficulty per activity. |

### Activities (selected with icons, top left)

1. **Free play.** Build anything. One composed card shows the total, each digit in its place colour. The broom icon clears the mat.
2. **Build the number.** Separate cards (e.g. `1000 300 40 2`) are shown, and the child builds the quantity. When it is correct and in standard form, the mat border turns green, a check mark pops in, the beads hop, an optional soft chime plays (C–E–G, synthesised with Web Audio), and the cards slide together into `1342`.
3. **Read the beads.** A quantity is laid on the mat. The child takes cards from the card bank, laid out as in the classroom (one column per place, 1–9 downwards), by tapping or dragging. Taking a second card of the same place swaps it; tapping a chosen card puts it back.
4. **Card superposition.** The child drags the cards onto the stack, where they align on the right. Stacked largest first, they read as the number with every digit keeping its colour. Hidden for the range 10, where every number is a single card.

The die icon gives a new number in activities 2–4. After a success it pulses gently.
Nothing advances by itself.

### Hidden parent menu

Press and hold the faint gear (top-right corner) for **1.2 s**. A ring fills during the
hold; a tap does nothing. Settings:

- background, mat, text and bead colours (preset swatches and a custom colour picker), with a warning in the menu when text/background or text/mat contrast is below 4.5:1;
- tray position (bottom / left / right; in "read the beads" the card bank goes left or right);
- bead size; card colours (Montessori / single colour); column labels (coloured dots / words);
- success sound on/off; largest number (10 / 100 / 1000 / 9999); which activities are offered (at least one stays on); settings language.

Everything is stored in `localStorage` on the device. Nothing is sent anywhere: there are no
analytics, no network calls, and a Content-Security-Policy (`connect-src 'self'`) blocks
requests to other origins.

`prefers-reduced-motion` is respected: the hop and pop become fades, and flights,
slides and the exchange become cross-fades.

## Run locally

Requires Node ≥ 22.18. The tests run TypeScript directly with Node's built-in test runner.

```sh
npm install        # only dev dependency: typescript
npm test           # type-check + 96 unit tests
npm start          # build to dist/ and serve on http://localhost:8080
```

Other scripts: `npm run build` (writes `dist/`), `npm run serve` (serve an existing `dist/`),
`npm run typecheck`, `npm run icons` (regenerates `public/icons/` procedurally).

To try it on an iPad on your network, serve `dist/` and open `http://<your-computer-ip>:8080`.
Offline mode needs HTTPS (or `localhost`), so the service worker only registers once the app
is deployed.

## Deploy to GitHub Pages

### A. Create an empty repository

On github.com click **+** → **New repository**, give it a name (e.g. `perles-dorees`) and
click **Create repository**. Leave "Add a README", ".gitignore" and "license" **unticked**:
the repository must be empty.

### B. Upload the code with git

1. **Install git** (once).
   - Mac: open **Terminal** (Spotlight: ⌘ + Space, type "Terminal"), type `git --version`
     and press Enter. If git is missing, macOS offers to install it: click **Install**.
   - Windows: download git from <https://git-scm.com/download/win> and install it with the
     default options. It adds a program called **Git Bash**.
2. **Create a GitHub token** (once). GitHub does not accept your password for uploads.
   On github.com: your photo (top right) → **Settings** → **Developer settings** →
   **Personal access tokens** → **Tokens (classic)** → **Generate new token (classic)**.
   Tick **repo** and **workflow**, click **Generate token**, and copy the token
   (it starts with `ghp_`). Keep it somewhere safe: it is shown only once.
3. **Open a terminal inside the project folder** (the unzipped `golden-beads` folder, the
   one that contains `package.json`).
   - Mac: in Terminal type `cd ` (with a space), drag the folder from Finder into the
     Terminal window, press Enter.
   - Windows: open the folder in File Explorer, right-click an empty area →
     **Open Git Bash here** (Windows 11: **Show more options** first).
   - Check: type `ls` and press Enter. You should see `package.json`, `src`, `public`.
4. **Run these commands one at a time** (press Enter after each). Replace the parts in
   `<…>` with your own details; the last line uses your GitHub username and repository name.
   ```sh
   git config --global user.name "<Your name>"
   git config --global user.email "<your email>"
   git init -b main
   git add .
   git commit -m "Perles dorées"
   git remote add origin https://github.com/<your-username>/perles-dorees.git
   git push -u origin main
   ```
5. **Sign in** when `git push` asks.
   - Windows: a GitHub sign-in window opens; choose **Sign in with your browser**.
   - Mac: Terminal asks for **Username** (your GitHub username) and **Password**: paste the
     token from step 2 (nothing appears while you paste — that is normal), press Enter.
6. **Check:** refresh the repository page on github.com. You should see the files,
   including a `.github` folder.

### C. Turn on GitHub Pages

In the repository: **Settings → Pages → Source: GitHub Actions**. Then open the **Actions**
tab: the workflow "Deploy to GitHub Pages" runs `npm ci`, `npm test`, `npm run build` and
publishes `dist/`. If it ran before Pages was enabled and failed, open it and click
**Re-run all jobs**. When it shows a green tick, the app is at
`https://<your-username>.github.io/perles-dorees/`.

To publish a later change, run in the same folder:
`git add .`, `git commit -m "what changed"`, `git push`.

All paths are relative, so the app works under any repository name.

## Add to the iPad home screen

1. Open the published URL in **Safari** on the iPad.
2. Tap the **Share** button, then **Add to Home Screen**, then **Add**.
3. Start it once from the home-screen icon while online. The service worker then caches the
   whole app, and it works offline from then on, full screen, without Safari's bars.

Tips: turn the iPad to landscape (a rotate icon is shown in portrait). Use **Guided Access**
(Settings → Accessibility) to keep the child inside the app. The chime follows the iPad's
silent switch.

Updates: after you deploy a new version, the app picks it up on the next launch while online.

## Project structure

```
src/
  logic/            pure TypeScript: no DOM, no timers (unit-tested)
    placeValue.ts   Counts, compose/decompose, standard form, capacity
    exchange.ts     10 → 1 and 1 → 10
    activities.ts   build/cards validation, superposition, seeded random targets
    contrast.ts     WCAG contrast ratio
  i18n/strings.ts   every string (fr-BE, en)
  settings.ts       schema, defaults, validation, localStorage persistence
  render/           layout (pure geometry), procedural bead sprites, mat, tray,
                    cards, icons, feedback (check mark, chime), animation helpers
  input/drag.ts     pointer-event drag sessions, one per finger
  modes/            the four activities
  parent/           long-press gate and the parent menu
  app.ts, main.ts   shell, theme, activity switching, service-worker registration
public/             index.html, styles.css, manifest, generated icons
scripts/            build (copy + generate sw.js), static server, icon generator
test/               unit tests (logic, settings, layout geometry)
```

### Logic module API (`src/logic`)

```ts
type Place = 0 | 1 | 2 | 3;                              // units, tens, hundreds, thousands
type Counts = readonly [number, number, number, number]; // indexed by place, may be ≥ 10

compose(c): number                    // value, any form
decompose(n): Counts                  // standard form
isStandardForm(c): boolean
placeValues(n): number[]              // 1042 → [1000, 40, 2]
capacity(p, top): number              // 19 per column, 9 for the highest column shown
add / remove(c, p, k): Counts         // immutable, throw past capacity / below zero
canExchangeUp / exchangeUp(c, p, top) // ten in p → one in p + 1
canBreakDown / breakDown(c, p, top)   // one in p → ten in p − 1
checkBuild(target, c): 'empty' | 'incomplete' | 'needs-exchange' | 'correct'
checkCards(target, picked): boolean
superpose(order): number              // what a right-aligned stack shows
randomTarget(max, rng, previous?), mulberry32(seed), shuffledCards(target, rng)
contrastRatio(a, b): number
```

### How it renders

Each bead category is drawn once, procedurally, into an off-screen canvas: a shaded bead,
a wired ten-bar, a 10×10 square, and an isometric cube whose three faces are the square
drawn through an affine transform. The mat only blits these bitmaps, on two layers: a
static layer, redrawn per column only when that column changes, and a dynamic layer for
whatever is moving. Drag ghosts are DOM elements moved with `translate3d`, which keeps
them on the compositor. When nothing moves, no frames are drawn.

Each column holds at most 19 items (9 for the highest column shown), in two groups of
ten, so a full group of ten is always visible. Units and ten-bars never overlap.
Hundreds and thousands fan out when space is short. In "read the beads" they are laid in
a non-overlapping grid, because there the child counts them.

## Browser support

iPadOS / Safari 13 and later (pointer events, ES modules), and current Chrome, Edge and
Firefox. The JavaScript is compiled to ES2018.

## What I'd improve next

1. **Addition with exchange (phase 2).** The logic (`sumCounts`, `normalize`) is already there. It needs two quantities laid on the mat, then combined, with the exchange as the central step, and the card notation of the sum.
2. **Testing on real hardware.** Measure frame times on an older iPad (6th gen, iPadOS 15–17) with Safari's Web Inspector. On this container, drags hold 60 fps even with the CPU throttled 6×, and the exchange animation is smooth without throttling. Then tune sprite resolution and the hundred-square bead count if needed.
3. **Optional tap-to-place.** Tapping a tray item could send it to the mat, for children with motor difficulties. It would be a parent setting, since dragging is part of the work.
4. **Stamp game and dynamic subtraction.** These are the next Montessori steps, and they reuse the same mat, cards and logic.
5. **A parent view of the work done** (which ranges, which activities). It would stay on the device and show no scores, as a calm observation log rather than a dashboard.
6. **A Montessori-style handwriting font for the numerals**, bundled for offline use (the cards currently use Helvetica).
7. **End-to-end tests.** The Playwright checks run during development (drag, exchange both ways, each activity's success, multi-touch, offline reload) could move into the repository and CI. That would need `@playwright/test` as a dev dependency.
8. **Accessibility for VoiceOver users.** Describe the mat's content in words and add a non-drag way to move beads.
