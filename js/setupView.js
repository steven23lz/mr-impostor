/* ==========================================================================
   SetupView — Players (3–20), Roles, Categories, Difficulty & Timers
   ========================================================================== */

import { GameEngine } from "./gameEngine.js";
import { MIN_PLAYERS, MAX_PLAYERS, cleanLabel } from "./utils.js";

export class SetupView {
  #ctx;
  #dom = {};
  #lastCatSignature = "";

  constructor(ctx) {
    this.#ctx = ctx;
    this.#cacheDOM();
    this.#bindEvents();
  }

  #cacheDOM() {
    const ids = [
      "setup-player-count", "form-add-player", "input-player-name", "btn-add-player",
      "player-input-error", "setup-player-list", "setup-player-hint",
      "setup-role-summary", "btn-imp-dec", "setup-imp-count", "btn-imp-inc",
      "toggle-mr-white", "mr-white-hint",
      "btn-elims-dec", "setup-max-elims", "btn-elims-inc", "max-elims-hint",
      "btn-toggle-all-cats", "setup-categories",
      "setup-difficulty", "setup-pool-info", "toggle-clue-timer", "toggle-disc-timer",
      "setup-clue-timer-desc", "setup-disc-timer-desc", "setup-start-error", "btn-start-game"
    ];
    for (const id of ids) this.#dom[id] = document.getElementById(id);
    this.#dom.diffButtons = Array.from(this.#dom["setup-difficulty"].querySelectorAll(".seg-btn"));
  }

  invalidateCache() {
    this.#lastCatSignature = "";
  }

  #bindEvents() {
    const d = this.#dom;
    const { sound } = this.#ctx;

    d["form-add-player"].addEventListener("submit", (e) => {
      e.preventDefault();
      const setup = this.#ctx.setup;
      const input = d["input-player-name"];
      const err = d["player-input-error"];
      const name = cleanLabel(input.value);

      if (!name) {
        err.textContent = "Please enter a player name.";
        err.hidden = false;
        sound.play("error");
        input.focus();
        return;
      }
      if (setup.players.length >= MAX_PLAYERS) {
        err.textContent = `You can have at most ${MAX_PLAYERS} players.`;
        err.hidden = false;
        sound.play("error");
        return;
      }
      if (setup.players.some((p) => p.toLowerCase() === name.toLowerCase())) {
        err.textContent = `"${name}" is already in the game. Use unique names.`;
        err.hidden = false;
        sound.play("error");
        input.focus();
        return;
      }

      err.hidden = true;
      setup.players.push(name);
      input.value = "";
      sound.play("add");
      sound.vibrate(15);
      GameEngine.clampSetupRoles(setup, true);
      this.#ctx.saveSetup();
      this.render();
      input.focus();
    });

    d["input-player-name"].addEventListener("input", () => {
      d["player-input-error"].hidden = true;
    });

    d["setup-player-list"].addEventListener("click", (e) => {
      const btn = e.target.closest(".player-chip-remove");
      if (!btn) return;
      const idx = Number(btn.dataset.index);
      if (Number.isNaN(idx)) return;
      sound.play("tap");
      this.#ctx.setup.players.splice(idx, 1);
      GameEngine.clampSetupRoles(this.#ctx.setup, true);
      this.#ctx.saveSetup();
      this.render();
    });

    d["btn-imp-dec"].addEventListener("click", () => {
      const setup = this.#ctx.setup;
      if (setup.impostorCount <= 1) return;
      setup.impostorCount--;
      sound.play("tap");
      this.#ctx.saveSetup();
      this.#renderRolesAndStart();
    });

    d["btn-imp-inc"].addEventListener("click", () => {
      const setup = this.#ctx.setup;
      const maxNonCiv = GameEngine.getMaxNonCivilians(setup.players.length);
      const mw = setup.includeMrWhite ? 1 : 0;
      if (setup.impostorCount >= maxNonCiv - mw) return;
      setup.impostorCount++;
      sound.play("tap");
      this.#ctx.saveSetup();
      this.#renderRolesAndStart();
    });

    d["toggle-mr-white"].addEventListener("change", (e) => {
      const setup = this.#ctx.setup;
      setup.includeMrWhite = e.target.checked;
      GameEngine.clampSetupRoles(setup, false);
      sound.play(e.target.checked ? "toggleOn" : "toggleOff");
      this.#ctx.saveSetup();
      this.#renderRolesAndStart();
    });

    d["btn-elims-dec"].addEventListener("click", () => {
      const setup = this.#ctx.setup;
      const cur = Number(setup.maxEliminations) || 0;
      if (cur <= 0) return;
      setup.maxEliminations = cur - 1;
      sound.play("tap");
      this.#ctx.saveSetup();
      this.#renderRolesAndStart();
    });

    d["btn-elims-inc"].addEventListener("click", () => {
      const setup = this.#ctx.setup;
      const maxAllowed = Math.max(0, setup.players.length - 2);
      const cur = Number(setup.maxEliminations) || 0;
      if (cur >= maxAllowed) return;
      setup.maxEliminations = cur + 1;
      sound.play("tap");
      this.#ctx.saveSetup();
      this.#renderRolesAndStart();
    });

    d["setup-categories"].addEventListener("click", (e) => {
      const btn = e.target.closest(".cat-chip");
      if (!btn) return;
      const setup = this.#ctx.setup;
      const cat = btn.dataset.cat;
      const idx = setup.categories.indexOf(cat);
      if (idx >= 0) {
        setup.categories.splice(idx, 1);
        btn.setAttribute("aria-pressed", "false");
        sound.play("toggleOff");
      } else {
        setup.categories.push(cat);
        btn.setAttribute("aria-pressed", "true");
        sound.play("toggleOn");
      }
      this.#ctx.saveSetup();
      this.#updatePoolAndStart();
    });

    d["btn-toggle-all-cats"].addEventListener("click", () => {
      const setup = this.#ctx.setup;
      const allCats = this.#ctx.wordBank.getAvailableCategories();
      const selectAll = setup.categories.length !== allCats.length;
      setup.categories = selectAll ? allCats.slice() : [];
      d["setup-categories"].querySelectorAll(".cat-chip").forEach((btn) => {
        btn.setAttribute("aria-pressed", String(selectAll));
      });
      sound.play(selectAll ? "toggleOn" : "toggleOff");
      this.#ctx.saveSetup();
      this.#updatePoolAndStart();
    });

    d["setup-difficulty"].addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn || btn.dataset.diff === this.#ctx.setup.difficulty) return;
      this.#ctx.setup.difficulty = btn.dataset.diff;
      sound.play("tap");
      this.#ctx.saveSetup();
      this.#renderCategories(true);
      this.#updatePoolAndStart();
    });

    d["toggle-clue-timer"].addEventListener("change", (e) => {
      this.#ctx.setup.useClueTimer = e.target.checked;
      sound.play(e.target.checked ? "toggleOn" : "toggleOff");
      this.#ctx.saveSetup();
    });

    d["toggle-disc-timer"].addEventListener("change", (e) => {
      this.#ctx.setup.useDiscussionTimer = e.target.checked;
      sound.play(e.target.checked ? "toggleOn" : "toggleOff");
      this.#ctx.saveSetup();
    });

    d["btn-start-game"].addEventListener("click", () => {
      if (this.#ctx.isLocked()) return;
      this.#ctx.lock(350);
      const setup = this.#ctx.setup;
      const n = setup.players.length;
      if (n < MIN_PLAYERS || n > MAX_PLAYERS) return;
      GameEngine.clampSetupRoles(setup, false);

      const initialScores = {};
      for (const name of setup.players) initialScores[name] = 0;

      const res = this.#ctx.engine.startRound({
        playerNames: setup.players.slice(),
        scores: initialScores,
        roundNumber: 1,
        config: {
          categories: setup.categories.slice(),
          difficulty: setup.difficulty,
          impostorCount: setup.impostorCount,
          includeMrWhite: setup.includeMrWhite,
          maxEliminations: Number(setup.maxEliminations) || 0,
          useClueTimer: setup.useClueTimer,
          useDiscussionTimer: setup.useDiscussionTimer
        }
      });

      if (!res.ok) {
        sound.play("error");
        this.#ctx.overlay.showToast("No unplayed pairs left in this selection! Choose another category or add custom words.");
        return;
      }

      sound.play("reveal");
      sound.vibrate(25);
      this.#ctx.navigateTo("reveal");
    });
  }

  render() {
    const d = this.#dom;
    const setup = this.#ctx.setup;
    const settings = this.#ctx.settings;
    GameEngine.clampSetupRoles(setup, false);

    const n = setup.players.length;
    d["setup-player-count"].textContent = `${n} / ${MAX_PLAYERS}`;

    const frag = document.createDocumentFragment();
    setup.players.forEach((name, idx) => {
      const li = document.createElement("li");
      li.className = "player-chip";
      const seat = document.createElement("span");
      seat.className = "player-seat";
      seat.textContent = String(idx + 1).padStart(2, "0");
      const span = document.createElement("span");
      span.className = "player-chip-name";
      span.textContent = name;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "player-chip-remove";
      btn.dataset.index = String(idx);
      btn.setAttribute("aria-label", `Remove ${name}`);
      btn.textContent = "×";
      li.append(seat, span, btn);
      frag.appendChild(li);
    });
    d["setup-player-list"].replaceChildren(frag);

    const atMax = n >= MAX_PLAYERS;
    d["input-player-name"].disabled = atMax;
    d["btn-add-player"].disabled = atMax;
    d["setup-player-hint"].textContent = atMax
      ? `Maximum of ${MAX_PLAYERS} players reached.`
      : `Add ${MIN_PLAYERS} to ${MAX_PLAYERS} players. Names are saved for next time.`;

    d["toggle-clue-timer"].checked = setup.useClueTimer;
    d["toggle-disc-timer"].checked = setup.useDiscussionTimer;
    d["setup-clue-timer-desc"].textContent = `${settings.clueSeconds}s per player (change in Settings)`;
    d["setup-disc-timer-desc"].textContent = `${settings.discussionSeconds}s debate countdown (change in Settings)`;

    this.#renderCategories(false);
    this.#renderRolesAndStart();
  }

  #renderCategories(forceRebuild) {
    const d = this.#dom;
    const setup = this.#ctx.setup;
    const wordBank = this.#ctx.wordBank;
    const allCats = wordBank.getAvailableCategories();
    setup.categories = setup.categories.filter((c) => allCats.includes(c));
    const selectedSet = new Set(setup.categories);

    for (const btn of d.diffButtons) {
      const active = btn.dataset.diff === setup.difficulty;
      btn.classList.toggle("seg-btn--active", active);
      btn.setAttribute("aria-checked", String(active));
    }

    const sig = `${wordBank.version}|${setup.difficulty}|${allCats.join(",")}`;
    if (forceRebuild || sig !== this.#lastCatSignature) {
      this.#lastCatSignature = sig;
      const frag = document.createDocumentFragment();
      for (const cat of allCats) {
        const left = wordBank.getCategoryRemaining(cat, setup.difficulty);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cat-chip";
        btn.dataset.cat = cat;
        btn.setAttribute("aria-pressed", String(selectedSet.has(cat)));

        const nameSpan = document.createElement("span");
        nameSpan.textContent = cat;
        const countSpan = document.createElement("span");
        countSpan.className = "cat-chip-count";
        countSpan.textContent = `(${left})`;

        btn.append(nameSpan, countSpan);
        frag.appendChild(btn);
      }
      d["setup-categories"].replaceChildren(frag);
    } else {
      d["setup-categories"].querySelectorAll(".cat-chip").forEach((btn) => {
        btn.setAttribute("aria-pressed", String(selectedSet.has(btn.dataset.cat)));
      });
    }
  }

  #renderRolesAndStart() {
    const d = this.#dom;
    const setup = this.#ctx.setup;
    const n = setup.players.length;
    const maxNonCiv = GameEngine.getMaxNonCivilians(n);
    const mwAllowed = n >= 5;

    d["toggle-mr-white"].checked = mwAllowed && setup.includeMrWhite;
    d["toggle-mr-white"].disabled = !mwAllowed;
    d["mr-white-hint"].textContent = mwAllowed
      ? "Gets no word and must bluff"
      : "Needs at least 5 players to keep a Civilian majority";

    const mwCount = d["toggle-mr-white"].checked ? 1 : 0;
    const maxImp = n >= MIN_PLAYERS ? Math.max(1, maxNonCiv - mwCount) : 1;
    d["setup-imp-count"].textContent = String(setup.impostorCount);
    d["btn-imp-dec"].disabled = setup.impostorCount <= 1 || n < MIN_PLAYERS;
    d["btn-imp-inc"].disabled = setup.impostorCount >= maxImp || n < MIN_PLAYERS;

    const maxAllowedElims = Math.max(0, n - 2);
    const curElims = Math.min(Math.max(0, Number(setup.maxEliminations) || 0), maxAllowedElims);
    setup.maxEliminations = curElims;
    d["setup-max-elims"].textContent = curElims === 0 ? "Off" : String(curElims);
    d["btn-elims-dec"].disabled = curElims <= 0 || n < MIN_PLAYERS;
    d["btn-elims-inc"].disabled = curElims >= maxAllowedElims || n < MIN_PLAYERS;
    d["max-elims-hint"].textContent = curElims === 0
      ? "Off — play until Final 2"
      : `Hidden roles win if still alive after ${curElims} elimination${curElims === 1 ? "" : "s"}`;

    const civCount = Math.max(0, n - setup.impostorCount - mwCount);
    if (n < MIN_PLAYERS) {
      const need = MIN_PLAYERS - n;
      d["setup-role-summary"].textContent = `Need ${need} more player${need === 1 ? "" : "s"}`;
    } else {
      d["setup-role-summary"].textContent = `${civCount} Civ · ${setup.impostorCount} Imp${mwCount ? " · 1 Mr. White" : ""}`;
    }

    this.#updatePoolAndStart();
  }

  #updatePoolAndStart() {
    const d = this.#dom;
    const setup = this.#ctx.setup;
    const allCats = this.#ctx.wordBank.getAvailableCategories();
    d["btn-toggle-all-cats"].textContent =
      setup.categories.length === allCats.length ? "Clear all" : "Select all";

    const stats = this.#ctx.wordBank.getPoolStats(setup.categories, setup.difficulty);
    d["setup-pool-info"].textContent = stats.total === 0
      ? "Select at least one category."
      : `${stats.remaining} unplayed pairs left (of ${stats.total}) — words never repeat`;

    const n = setup.players.length;
    const mwCount = n >= 5 && setup.includeMrWhite ? 1 : 0;
    const civCount = Math.max(0, n - setup.impostorCount - mwCount);
    const canStart = n >= MIN_PLAYERS && n <= MAX_PLAYERS && stats.remaining > 0 && civCount > setup.impostorCount + mwCount;

    d["btn-start-game"].disabled = !canStart;
    const err = d["setup-start-error"];
    if (n < MIN_PLAYERS) {
      err.textContent = `Add at least ${MIN_PLAYERS} players to start.`;
      err.hidden = false;
    } else if (stats.total === 0) {
      err.textContent = "Select at least one category with available word pairs.";
      err.hidden = false;
    } else if (stats.remaining === 0) {
      err.textContent = "All pairs in this selection have been played! Select another category, add custom words, or reset played history in Word Packs.";
      err.hidden = false;
    } else {
      err.hidden = true;
    }
  }
}
