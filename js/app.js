/* ==========================================================================
   MrImpostorApp — Top-Level Application Router, Settings & Lifecycle
   ========================================================================== */

import { WORD_CATEGORIES } from "../words.js";
import { StorageService } from "./storage.js";
import { SoundEngine } from "./sound.js";
import { CountdownTimer, WakeLockManager } from "./timer.js";
import { WordBankManager } from "./wordBank.js";
import { PresetManager } from "./presets.js";
import { APP_VERSION, CHANGELOG_ENTRIES } from "./changelog.js";
import { GameEngine } from "./gameEngine.js";
import { OverlayController } from "./overlay.js";
import { SetupView } from "./setupView.js";
import { WordsView } from "./wordsView.js";
import { GameView } from "./gameView.js";
import { MAX_PLAYERS } from "./utils.js";

const DEFAULT_SETTINGS = Object.freeze({
  theme: "dark",
  holdToReveal: true,
  sound: true,
  vibration: true,
  clueSeconds: 30,
  discussionSeconds: 120,
  points: {
    civilianWin: 2,
    impostorWin: 10,
    mrWhiteGuess: 6,
    mrWhiteSurvive: 10
  },
  targetPoints: 0
});

const TOPBAR_TITLES = Object.freeze({
  setup: "New Game Setup",
  words: "Word Packs & My Words",
  rules: "How to Play",
  settings: "Settings",
  changelog: "What's New",
  reveal: "Secret Reveal",
  clues: "Clue Round",
  discussion: "Discussion",
  vote: "Eliminate a Player",
  elimination: "Elimination",
  results: "Round Results"
});

const UPDATE_ALLOWED_SCREENS = new Set(["home", "results"]);

export class MrImpostorApp {
  #storage;
  #sound;
  #wakeLock;
  #timer;
  #wordBank;
  #presets;
  #engine;
  #overlay;

  #setupView;
  #wordsView;
  #gameView;

  #dom = {};
  #screens = new Map();
  #settings;
  #setup;
  #currentScreen = "home";
  #actionLockUntil = 0;
  #waitingWorker = null;
  #updateDismissed = false;
  #refreshRequested = false;
  #reloadingForUpdate = false;

  constructor() {
    this.#storage = new StorageService();
    this.#settings = this.#loadSettings();
    this.#setup = this.#loadSetup();
    this.#sound = new SoundEngine({
      sound: this.#settings.sound,
      vibration: this.#settings.vibration
    });
    this.#wakeLock = new WakeLockManager();
    this.#timer = new CountdownTimer();
    this.#wordBank = new WordBankManager(this.#storage);
    this.#presets = new PresetManager(this.#storage);
    this.#engine = new GameEngine(this.#storage, this.#wordBank);
    this.#overlay = new OverlayController(() => {
      if (GameEngine.GAME_PHASES.has(this.#currentScreen) && this.#engine.isActive) {
        this.#promptLeaveGame();
      }
    });

    const ctx = this.#createContext();
    this.#setupView = new SetupView(ctx);
    this.#wordsView = new WordsView(ctx);
    this.#gameView = new GameView(ctx);

    this.#cacheDOM();
    this.#bindEvents();
    this.#applyTheme(this.#settings.theme);
    this.#registerServiceWorker();
    this.navigateTo(this.#engine.restoreSafeOnReload() || "home");
  }

  #createContext() {
    const self = this;
    return {
      get settings() { return self.#settings; },
      get setup() { return self.#setup; },
      sound: this.#sound,
      timer: this.#timer,
      wordBank: this.#wordBank,
      presets: this.#presets,
      engine: this.#engine,
      overlay: this.#overlay,
      saveSetup: () => this.#saveSetup(),
      navigateTo: (name) => this.navigateTo(name),
      isLocked: () => Date.now() < this.#actionLockUntil,
      lock: (ms = 320) => { this.#actionLockUntil = Date.now() + ms; }
    };
  }

  #loadSettings() {
    const saved = this.#storage.getJSON(StorageService.KEYS.SETTINGS, {});
    const merged = {
      ...DEFAULT_SETTINGS,
      ...saved,
      points: { ...DEFAULT_SETTINGS.points, ...(saved?.points || {}) }
    };
    if (merged.theme !== "light" && merged.theme !== "dark") merged.theme = "dark";
    return merged;
  }

  #saveSettings() {
    this.#storage.setJSON(StorageService.KEYS.SETTINGS, this.#settings);
    this.#storage.set(StorageService.KEYS.THEME, this.#settings.theme);
  }

  #loadSetup() {
    const saved = this.#storage.getJSON(StorageService.KEYS.SETUP, {});
    const knownPrev = Array.isArray(saved.knownCategories) ? new Set(saved.knownCategories) : new Set();
    let cats = Array.isArray(saved.categories) && saved.categories.length > 0
      ? saved.categories.slice()
      : WORD_CATEGORIES.slice();
    // Auto-select brand-new built-in categories added in app updates
    if (Array.isArray(saved.categories) && saved.categories.length > 0) {
      for (const cat of WORD_CATEGORIES) {
        if (!knownPrev.has(cat) && !cats.includes(cat)) cats.push(cat);
      }
    }
    return {
      players: Array.isArray(saved.players) ? saved.players.slice(0, MAX_PLAYERS) : [],
      categories: cats,
      knownCategories: WORD_CATEGORIES.slice(),
      difficulty: saved.difficulty || "mixed",
      impostorCount: saved.impostorCount || 1,
      includeMrWhite: Boolean(saved.includeMrWhite),
      whiteManHint: Boolean(saved.whiteManHint),
      mysteryMode: Boolean(saved.mysteryMode),
      maxEliminations: Number(saved.maxEliminations) || 0,
      useClueTimer: Boolean(saved.useClueTimer),
      useDiscussionTimer: Boolean(saved.useDiscussionTimer),
      lastPlayerCount: saved.lastPlayerCount || 0
    };
  }

  #saveSetup() {
    this.#storage.setJSON(StorageService.KEYS.SETUP, this.#setup);
  }

  #cacheDOM() {
    document.querySelectorAll(".screen").forEach((sec) => {
      this.#screens.set(sec.id.replace("screen-", ""), sec);
    });

    const ids = [
      "update-banner", "btn-update-refresh", "btn-update-dismiss",
      "app-topbar", "btn-topbar-back", "topbar-title", "topbar-badge",
      "btn-home-new", "btn-home-words", "btn-home-rules", "btn-home-settings", "btn-home-changelog",
      "set-theme-light", "set-hold-reveal", "set-sound", "btn-test-sound", "set-vibration", "set-clue-secs", "set-disc-secs",
      "set-pts-civ", "set-pts-imp", "set-pts-mw-guess", "set-pts-mw-survive",
      "set-target-pts", "settings-version-pill", "btn-settings-changelog", "btn-reset-all",
      "changelog-list"
    ];
    for (const id of ids) this.#dom[id] = document.getElementById(id);
    this.#dom.metaColorScheme = document.querySelector('meta[name="color-scheme"]');
    this.#dom.metaThemeColor = document.querySelector('meta[name="theme-color"]');
  }

  #bindEvents() {
    const d = this.#dom;

    window.addEventListener("storage", (e) => {
      if (e.key === StorageService.KEYS.THEME && (e.newValue === "light" || e.newValue === "dark")) {
        this.#applyTheme(e.newValue);
        if (this.#currentScreen === "settings") this.#renderSettings();
      }
    });

    d["btn-topbar-back"].addEventListener("click", () => {
      this.#sound.play("tap");
      if (GameEngine.GAME_PHASES.has(this.#currentScreen) && this.#engine.isActive) {
        this.#promptLeaveGame();
      } else {
        this.navigateTo("home");
      }
    });

    d["btn-home-new"].addEventListener("click", () => { this.#sound.play("tap"); this.navigateTo("setup"); });
    d["btn-home-words"].addEventListener("click", () => { this.#sound.play("tap"); this.navigateTo("words"); });
    d["btn-home-rules"].addEventListener("click", () => { this.#sound.play("tap"); this.navigateTo("rules"); });
    d["btn-home-settings"].addEventListener("click", () => { this.#sound.play("tap"); this.navigateTo("settings"); });
    d["btn-home-changelog"].addEventListener("click", () => { this.#sound.play("tap"); this.navigateTo("changelog"); });
    d["btn-settings-changelog"].addEventListener("click", () => { this.#sound.play("tap"); this.navigateTo("changelog"); });

    d["btn-home-changelog"].textContent = `${APP_VERSION} · What's New`;
    d["settings-version-pill"].textContent = APP_VERSION;

    d["set-theme-light"].addEventListener("change", (e) => {
      this.#applyTheme(e.target.checked ? "light" : "dark");
      this.#saveSettings();
      this.#sound.play(e.target.checked ? "toggleOn" : "toggleOff");
    });

    d["set-hold-reveal"].addEventListener("change", (e) => {
      this.#settings.holdToReveal = e.target.checked;
      this.#saveSettings();
      this.#sound.play(e.target.checked ? "toggleOn" : "toggleOff");
    });

    d["set-sound"].addEventListener("change", (e) => {
      this.#settings.sound = e.target.checked;
      this.#sound.setOptions({ sound: this.#settings.sound });
      this.#saveSettings();
      if (this.#settings.sound) this.#sound.play("reveal");
    });

    d["btn-test-sound"].addEventListener("click", () => {
      if (!this.#settings.sound) {
        this.#overlay.showToast("Sound is off in Settings");
        return;
      }
      this.#sound.unlock();
      this.#sound.play("reveal");
    });

    d["btn-update-refresh"].addEventListener("click", () => {
      if (!this.#waitingWorker || this.#reloadingForUpdate) return;
      this.#refreshRequested = true;
      d["update-banner"].hidden = true;
      this.#waitingWorker.postMessage({ type: "SKIP_WAITING" });
    });

    d["btn-update-dismiss"].addEventListener("click", () => {
      this.#sound.play("tap");
      this.#updateDismissed = true;
      this.#syncUpdateBanner();
    });

    d["set-vibration"].addEventListener("change", (e) => {
      this.#settings.vibration = e.target.checked;
      this.#sound.setOptions({ vibration: this.#settings.vibration });
      this.#saveSettings();
      if (this.#settings.vibration) this.#sound.vibrate(25);
    });

    this.#bindNumSetting("set-clue-secs", 10, 180, (v) => { this.#settings.clueSeconds = v; });
    this.#bindNumSetting("set-disc-secs", 30, 600, (v) => { this.#settings.discussionSeconds = v; });
    this.#bindNumSetting("set-pts-civ", 0, 100, (v) => { this.#settings.points.civilianWin = v; });
    this.#bindNumSetting("set-pts-imp", 0, 100, (v) => { this.#settings.points.impostorWin = v; });
    this.#bindNumSetting("set-pts-mw-guess", 0, 100, (v) => { this.#settings.points.mrWhiteGuess = v; });
    this.#bindNumSetting("set-pts-mw-survive", 0, 100, (v) => { this.#settings.points.mrWhiteSurvive = v; });
    this.#bindNumSetting("set-target-pts", 0, 500, (v) => { this.#settings.targetPoints = v; });

    d["btn-reset-all"].addEventListener("click", async () => {
      const ok = await this.#overlay.confirm(
        "Reset all data?",
        "This permanently deletes saved player names, custom words, played word history, active game, and restores default settings.",
        "Reset Everything",
        true
      );
      if (!ok) return;

      this.#storage.clearAll();
      this.#settings = this.#loadSettings();
      this.#setup = this.#loadSetup();
      this.#wordBank.reload();
      this.#presets.reload();
      this.#engine.endSession();
      this.#sound.setOptions({ sound: this.#settings.sound, vibration: this.#settings.vibration });
      this.#setupView.invalidateCache();
      this.#wordsView.invalidateCache();

      this.#applyTheme(this.#settings.theme);
      this.#renderSettings();
      this.#sound.play("hide");
      this.#overlay.showToast("All app data has been reset.");
    });
  }

  #bindNumSetting(id, min, max, setter) {
    this.#dom[id].addEventListener("change", (e) => {
      let val = parseInt(e.target.value, 10);
      if (Number.isNaN(val)) val = min;
      val = Math.min(max, Math.max(min, val));
      e.target.value = val;
      setter(val);
      this.#saveSettings();
    });
  }

  #applyTheme(theme) {
    const mode = theme === "light" ? "light" : "dark";
    this.#settings.theme = mode;
    document.documentElement.dataset.theme = mode;
    if (this.#dom.metaColorScheme) this.#dom.metaColorScheme.content = mode;
    if (this.#dom.metaThemeColor) {
      this.#dom.metaThemeColor.content = mode === "light" ? "#f4ece0" : "#141210";
    }
  }

  #onWaitingWorker(worker) {
    if (!worker) return;
    if (this.#waitingWorker !== worker) {
      this.#waitingWorker = worker;
      this.#updateDismissed = false;
    }
    this.#syncUpdateBanner();
  }

  #syncUpdateBanner() {
    const canShow =
      Boolean(this.#waitingWorker) &&
      !this.#updateDismissed &&
      UPDATE_ALLOWED_SCREENS.has(this.#currentScreen);
    this.#dom["update-banner"].hidden = !canShow;
  }

  #registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    if (location.protocol !== "http:" && location.protocol !== "https:") return;

    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!this.#refreshRequested || this.#reloadingForUpdate) return;
      this.#reloadingForUpdate = true;
      window.location.reload();
    });

    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register("./sw.js")
        .then((reg) => {
          if (reg.waiting && navigator.serviceWorker.controller) {
            this.#onWaitingWorker(reg.waiting);
          }
          reg.addEventListener("updatefound", () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener("statechange", () => {
              if (installing.state === "installed" && navigator.serviceWorker.controller) {
                this.#onWaitingWorker(reg.waiting || installing);
              }
            });
          });
        })
        .catch(() => {});
    });
  }

  async #promptLeaveGame() {
    const ok = await this.#overlay.confirm(
      "Leave current game?",
      "Ending now will clear the active round and scoreboard.",
      "Leave Game",
      true
    );
    if (ok) {
      this.#timer.stop();
      this.#engine.endSession();
      this.#overlay.setBackGuard(false);
      this.#sound.play("hide");
      this.navigateTo("home");
    }
  }

  navigateTo(screenName) {
    this.#timer.stop();
    this.#currentScreen = screenName;

    this.#screens.forEach((sec, name) => {
      const active = name === screenName;
      sec.hidden = !active;
      sec.classList.toggle("screen--active", active);
    });

    const topbar = this.#dom["app-topbar"];
    const badge = this.#dom["topbar-badge"];

    if (screenName === "home") {
      topbar.hidden = true;
      this.#wakeLock.release();
      this.#overlay.setBackGuard(false);
    } else {
      topbar.hidden = false;
      this.#dom["topbar-title"].textContent = TOPBAR_TITLES[screenName] || "Mr. Impostor";
      if (GameEngine.GAME_PHASES.has(screenName) && this.#engine.state) {
        badge.textContent = `Round ${this.#engine.state.roundNumber}`;
        badge.hidden = false;
        this.#wakeLock.acquire();
        this.#overlay.setBackGuard(true);
      } else {
        badge.hidden = true;
        this.#wakeLock.release();
        this.#overlay.setBackGuard(false);
      }
    }

    window.scrollTo(0, 0);
    this.#syncUpdateBanner();

    switch (screenName) {
      case "setup": this.#setupView.render(); break;
      case "words": this.#wordsView.render(); break;
      case "settings": this.#renderSettings(); break;
      case "changelog": this.#renderChangelog(); break;
      case "reveal": this.#gameView.renderReveal(); break;
      case "clues": this.#gameView.renderClues(); break;
      case "discussion": this.#gameView.renderDiscussion(); break;
      case "vote": this.#gameView.renderVote(); break;
      case "elimination": this.#gameView.renderElimination(); break;
      case "results": this.#gameView.renderResults(); break;
    }
  }

  #renderSettings() {
    const d = this.#dom;
    const s = this.#settings;
    d["set-theme-light"].checked = s.theme === "light";
    d["set-hold-reveal"].checked = Boolean(s.holdToReveal);
    d["set-sound"].checked = Boolean(s.sound);
    d["set-vibration"].checked = Boolean(s.vibration);
    d["set-clue-secs"].value = s.clueSeconds;
    d["set-disc-secs"].value = s.discussionSeconds;
    d["set-pts-civ"].value = s.points.civilianWin;
    d["set-pts-imp"].value = s.points.impostorWin;
    d["set-pts-mw-guess"].value = s.points.mrWhiteGuess;
    d["set-pts-mw-survive"].value = s.points.mrWhiteSurvive;
    d["set-target-pts"].value = s.targetPoints;
  }

  #renderChangelog() {
    const container = this.#dom["changelog-list"];
    if (container.childElementCount > 0) return;

    const frag = document.createDocumentFragment();
    for (const entry of CHANGELOG_ENTRIES) {
      const card = document.createElement("article");
      card.className = "card changelog-card";

      const header = document.createElement("div");
      header.className = "card-header";
      const ver = document.createElement("span");
      ver.className = "pill pill--accent";
      ver.textContent = entry.version;
      const date = document.createElement("span");
      date.className = "helper-text";
      date.textContent = entry.date;
      header.append(ver, date);

      const title = document.createElement("h3");
      title.className = "card-title";
      title.textContent = entry.title;

      const ul = document.createElement("ul");
      ul.className = "changelog-items";
      for (const line of entry.items) {
        const li = document.createElement("li");
        li.textContent = line;
        ul.appendChild(li);
      }

      card.append(header, title, ul);
      frag.appendChild(card);
    }
    container.replaceChildren(frag);
  }
}
