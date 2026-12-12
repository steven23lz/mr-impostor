/* ==========================================================================
   In-App Changelog ("What's New")
   ========================================================================== */

export const APP_VERSION = "v1.6";

export const CHANGELOG_ENTRIES = Object.freeze([
  {
    version: "v1.6",
    date: "Dec 2026",
    title: "Party Night Mega Update",
    items: [
      "Added 200 new word pairs across 4 new categories: Video Games, Music & Artists, Brands, and Anime (700 built-in pairs total).",
      "WhiteMan Close-Guess Approval: if WhiteMan's guess has a minor typo or phrasing difference, the group can tap 'Count as Correct' or 'Wrong' without revealing the secret word.",
      "Edit Players Between Rounds: add latecomers (at 0 pts) or remove departing players right on Round Results without losing the scoreboard.",
      "Forgot My Word? Peek: discreet Press-and-Hold peek dialog during Clues and Discussion if someone forgets their word.",
      "Press-and-Hold Secret Reveal (anti-peek option in Settings, on by default) so the secret word hides the moment you lift your finger.",
      "Saved Player Groups (e.g. Barkada, Family) + Shuffle & Reorder seat controls in Setup.",
      "Optional WhiteMan Category Hint and Mystery Mode (randomized hidden role counts so players can't count).",
      "Match Awards / Superlatives (Master Impostor, Sharpest Detective, Smooth Bluffer, On Fire) + one-tap Copy Scoreboard for group chats.",
      "Landscape phone & tablet layout polish, plus this in-app Changelog."
    ]
  },
  {
    version: "v1.5",
    date: "Dec 2026",
    title: "Robust Rules, Max Eliminations & WhiteMan",
    items: [
      "Renamed Mr. White to WhiteMan across all screens and rules.",
      "Added custom Max Eliminations limit in Setup (e.g., 4 eliminations for 8 players) with a live 'Elims left' counter during gameplay.",
      "WhiteMan never speaks first on Clue Round 1 so they always hear at least one clue before bluffing.",
      "Multi-Impostor word privacy & smart endgame: words stay secret until all Impostors are caught, and Impostors win immediately once Civilians are mathematically outnumbered.",
      "Added color-coded animated victory reveal banners and distinct win fanfare sounds."
    ]
  },
  {
    version: "v1.4",
    date: "Dec 2026",
    title: "Fairness Fixes, Test Sound & Offline Update Banner",
    items: [
      "Fixed word privacy on Elimination so eliminated Civilians never leak the Civilian word mid-round.",
      "Added a 2nd confirmation prompt before eliminating any player.",
      "Placed Skip Elimination directly on the Discussion screen for one-tap skips.",
      "Switched to circular rotating starting speaker order across clue rounds and new rounds.",
      "Added distinct role-reveal sounds, a Test Sound button with iPhone Silent-switch hint in Settings, and a safe 'A new version is ready' update banner."
    ]
  },
  {
    version: "v1.3",
    date: "Dec 2026",
    title: "Noir Spy Dossier Redesign & Skip Elimination",
    items: [
      "Redesigned the entire UI with the custom Noir Spy Dossier dark theme and Daylight Kraft Paper light theme.",
      "Added compact 2-column numbered grids and sticky thumb-reachable footers built for 20-player parties.",
      "Added the option to skip elimination and continue to another clue round."
    ]
  },
  {
    version: "v1.2",
    date: "Dec 2026",
    title: "20 Players, 500 Words & Real-Life Group Vote",
    items: [
      "Expanded max players from 12 to 20 with automatic Civilian-majority role scaling.",
      "Expanded built-in word bank to 500 pairs with permanent no-repeat tracking.",
      "Replaced pass-the-phone ballots with streamlined real-life Group Vote elimination.",
      "Split JavaScript into clean native ES Modules for faster performance."
    ]
  },
  {
    version: "v1.0",
    date: "Dec 2026",
    title: "Initial Offline PWA Launch",
    items: [
      "Launched Mr. Impostor as a 100% offline pass-and-play PWA for Android Chrome and iOS Safari with custom words, timers, scoring, and synthesized Web Audio sound effects."
    ]
  }
]);
