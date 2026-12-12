# Mr. Impostor

**Play Live:** [https://mr-impostor.netlify.app](https://mr-impostor.netlify.app)

A fast, offline-first, pass-and-play social deduction word party game designed to run on **one shared phone** for **3–20 players**. Built with plain HTML5, CSS3, and modular vanilla JavaScript (ES Modules) — no frameworks, no build step, no backend, no ads, no accounts, and no purchases. Works on both **Android (Chrome)** and **iOS (Safari)** even in Airplane Mode.

---

## How to Play

1. **Roles:**
   - **Civilians** all receive the exact same secret word (e.g., *plane*).
   - **Impostors** receive a similar but different word (e.g., *rocket*) — and **do not know** they are the Impostor. No role label is ever shown during secret reveal.
   - **WhiteMan** *(optional, 5+ players)* receives **no word** (`"You have no word - bluff!"`) and must listen closely to blend in.
   - Word direction is randomly flipped (50/50) each round so pairs cannot be memorized.
   - Civilian majority is always enforced at game start.
2. **Secret Reveal (Hold-to-Reveal):** Pass the phone around. Each player **presses and holds** to peek at their secret word privately (anti-peek toggleable in Settings), then taps **Hide & Pass** so nobody else can see.
3. **Clue Round:** Each player gives one short verbal clue out loud without saying their word. WhiteMan never speaks first on Clue Round 1, and the starting speaker rotates forward by one player every clue round and every new round. Forgot your word mid-round? Tap **Forgot Word?** to peek privately with press-and-hold.
4. **Discussion & Group Vote:** Debate out loud, then either tap **Skip Elimination — Next Clue Round** (does not spend an elimination chance) or tap **Choose Who to Eliminate** (with a 2nd confirmation prompt).
   - **Leak-Proof Word Privacy:** Secret words stay hidden mid-round until **all** Impostors are caught (eliminated Civilians or partial Impostor catches never leak words early).
   - If **WhiteMan** is caught, they get **one typed guess** at the Civilian word to steal the round. Exact matches win instantly; close answers (typos, plurals, synonyms) let the group decide **Count as Correct** or **Wrong** without ever revealing the Civilian word.
5. **Win Conditions:**
   - **Civilians win** when all Impostors and WhiteMan are eliminated.
   - **Impostors win** when only 2 players remain, when 2+ Impostors outnumber the last Civilian, or when Civilians run out of **Max Eliminations** (optional custom limit in Setup — e.g. 4 eliminations for 8 players).
   - **WhiteMan wins** by guessing the Civilian word when caught, by surviving to the final 2, or by surviving the Max Eliminations limit.
   - If both an Impostor and WhiteMan survive at the end, **both win**.

---

## Key Features

- **3–20 Players & Party Setup:** Compact 2-column grids (3-column on tablets), **Saved Player Groups** (e.g., *Barkada*, *Family*), seat reordering (`↑`/`↓`), and one-tap **Shuffle Seats** to match real-world seating.
- **700 Curated Word Pairs (14 Categories):** 50 pairs each in *Food & Drink*, *Animals*, *Places*, *Objects*, *Movies & TV*, *Sports*, *Jobs*, *Tech*, *School*, *Filipino/Local*, *Video Games*, *Music & Artists*, *Brands*, and *Anime*, across Easy, Medium, and Hard difficulties.
- **Party Modifiers:** Optional **Mystery Mode** (secretly randomizes Impostor & WhiteMan counts within Civilian-majority bounds), **WhiteMan Category Hint** (gives WhiteMan the word's category to help bluff), and custom **Max Eliminations** limit.
- **Anti-Peek Privacy Tools:** Default **Hold-to-Reveal** secret cards and an in-round **Forgot Word?** private press-and-hold peek dialog during Clues & Discussion.
- **Smart WhiteMan Close-Guess Review:** Exact matches auto-win; near-misses prompt a group host review (**Count as Correct** / **Wrong**) without spoiling the Civilian word.
- **Live Session Management:** **Edit Players Between Rounds** (add latecomers at `0 pts` or remove departing players while preserving everyone's scores), **Session Awards** (*Master Impostor*, *Sharpest Detective*, *Smooth Bluffer*, *On Fire*), and one-tap **Copy Scoreboard** for Messenger / Viber / WhatsApp group chats.
- **Permanent No-Repeat Tracking:** Played pairs are saved in `localStorage` and never automatically repeat unless you manually reset played word history in Word Packs.
- **My Words (Custom Packs):** Add, edit, and delete your own pairs with duplicate protection and JSON import/export backup.
- **Configurable Scoring & Timers:** Customize points, optional "First to X Points" match target, optional per-player clue timer, and discussion countdown timer.
- **Synthesized Offline Audio & Haptics:** Built-in Web Audio API sound effects (including distinct Civilian, Impostor, and WhiteMan reveal stings + a **Test Sound** button in Settings) with automatic iOS Safari audio unlock.
- **Noir Spy Dossier Theme & Multi-Orientation Polish:** Custom Dark mode (default) and Daylight Kraft Paper Light mode, responsive from 320px portrait phones to landscape phones and tablets with safe-area notch support.
- **Full Offline PWA & In-App Changelog:** Versioned cache-first Service Worker with an in-app **"A new version is ready"** update banner (only shown on Home or Round Results, never mid-game), **What's New** version changelog screen, Screen Wake Lock, and automatic mid-game refresh recovery.

---

## Project Structure

```text
├── index.html          # Semantic PWA shell, iOS meta tags, all screens & native <dialog> modals
├── style.css           # Noir Spy Dossier dark/light theme, 20-player grids, tablet & landscape polish
├── words.js            # 700 curated built-in word pairs across 14 categories
├── app.js              # ES module entry point
├── manifest.json       # Standalone portrait PWA manifest
├── sw.js               # Versioned cache-first Service Worker with SKIP_WAITING update flow
├── icons/              # 192x192, 512x512 maskable icons & 180x180 apple-touch-icon
└── js/
    ├── app.js          # Top-level screen router, Settings, Changelog, theme sync & SW update banner
    ├── changelog.js    # In-app version history (What's New) & current APP_VERSION
    ├── gameEngine.js   # Pure game rules, Mystery Mode, host guess review, roster edits, awards & scoring
    ├── gameView.js     # Hold-to-Reveal, Peek, Clues, Discussion, Group Vote, Elimination & Results UI
    ├── presets.js      # Saved Player Groups (presets) localStorage manager
    ├── setupView.js    # Player roster, seat reorder/shuffle, presets, role scaling & modifiers UI
    ├── wordsView.js    # Word Packs stats, history reset & My Words CRUD / JSON import-export
    ├── wordBank.js     # O(1) indexed word pool & permanent no-repeat persistence
    ├── sound.js        # Safari-unlocked synthesized Web Audio SFX & haptics
    ├── timer.js        # Drift-free wall-clock countdown timer & Screen Wake Lock
    ├── overlay.js      # Native <dialog> confirmation modals, toasts & back-button guard
    ├── storage.js      # Safe localStorage persistence wrapper
    └── utils.js        # Shared constants & pure utilities
```

---

## Run Locally

Because the app uses native ES Modules and a Service Worker, serve it over a local HTTP server (rather than opening `index.html` via `file://`):

```bash
python -m http.server 8000 --bind 0.0.0.0
```

Then open **http://localhost:8000** on your computer (or `http://<your-local-ip>:8000` on a phone connected to the same Wi-Fi).

---

## Install Offline on Mobile

- **Android (Chrome):** Open [https://mr-impostor.netlify.app](https://mr-impostor.netlify.app) online → tap **⋮** → **Install app** → open once from the Home Screen icon → ready for Airplane Mode.
- **iPhone (Safari):** Open [https://mr-impostor.netlify.app](https://mr-impostor.netlify.app) online in Safari → tap **Share** → **Add to Home Screen** → open once from the Home Screen icon → ready for Airplane Mode. *(Turn off the side Silent switch to hear sound effects.)*

---

## Updating Cached Files

Whenever you edit any app file, bump `CACHE_VERSION` in `sw.js` (e.g., `mr-impostor-v9` → `mr-impostor-v10`) before redeploying so installed phones detect the update and show the refresh banner.
