/* ==========================================================================
   SetupView — Players (3–20), Roles, Categories, Difficulty & Timers
   ========================================================================== */

import { GameEngine } from "./gameEngine.js";
import { MIN_PLAYERS, MAX_PLAYERS, cleanLabel, shuffle } from "./utils.js";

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
      "setup-player-count", "btn-shuffle-seats", "form-add-player", "input-player-name", "btn-add-player",
      "player-input-error", "setup-player-list", "setup-player-hint",
      "btn-save-preset", "setup-presets-list", "setup-presets-empty",
      "dialog-save-preset", "form-save-preset", "input-preset-name", "preset-error", "btn-preset-cancel",
      "setup-role-summary", "btn-imp-dec", "setup-imp-count", "btn-imp-inc",
      "toggle-mr-white", "mr-white-hint", "row-wm-hint", "toggle-wm-hint",
      "toggle-mystery-mode", "mystery-mode-hint",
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
      const moveBtn = e.target.closest(".player-chip-move");
      if (moveBtn) {
        const idx = Number(moveBtn.dataset.index);
        const dir = Number(moveBtn.dataset.move);
        const target = idx + dir;
        const list = this.#ctx.setup.players;
        if (target < 0 || target >= list.length) return;
        const tmp = list[idx];
        list[idx] = list[target];
        list[target] = tmp;
        sound.play("tap");
        this.#ctx.saveSetup();
        this.render();
        return;
      }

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

    d["btn-shuffle-seats"].addEventListener("click", () => {
      if (this.#ctx.setup.players.length < 2) return;
      this.#ctx.setup.players = shuffle(this.#ctx.setup.players);
      sound.play("next");
      this.#ctx.saveSetup();
      this.#ctx.overlay.showToast("Seating order shuffled!", 1500);
      this.render();
    });

    // Saved Player Groups (Presets)
    d["btn-save-preset"].addEventListener("click", () => {
      if (this.#ctx.setup.players.length < MIN_PLAYERS) {
        sound.play("error");
        this.#ctx.overlay.showToast(`Add at least ${MIN_PLAYERS} players before saving a group.`);
        return;
      }
      sound.play("tap");
      d["input-preset-name"].value = "";
      d["preset-error"].hidden = true;
      d["dialog-save-preset"].showModal();
      d["input-preset-name"].focus();
    });

    d["btn-preset-cancel"].addEventListener("click", () => {
      sound.play("tap");
      d["dialog-save-preset"].close();
    });

    d["form-save-preset"].addEventListener("submit", (e) => {
      e.preventDefault();
      const name = cleanLabel(d["input-preset-name"].value);
      if (!name) {
        d["preset-error"].textContent = "Enter a group name (e.g. Barkada).";
        d["preset-error"].hidden = false;
        sound.play("error");
        return;
      }
      this.#ctx.presets.save(name, this.#ctx.setup.players);
      d["preset-error"].hidden = true;
      d["dialog-save-preset"].close();
      sound.play("add");
      this.#ctx.overlay.showToast(`Saved group "${name}"!`);
      this.#renderPresets();
    });

    d["setup-presets-list"].addEventListener("click", async (e) => {
      const delBtn = e.target.closest(".preset-chip-del");
      if (delBtn) {
        const preset = this.#ctx.presets.getById(delBtn.dataset.id);
        if (!preset) return;
        const ok = await this.#ctx.overlay.confirm(
          "Delete saved group?",
          `Remove "${preset.name}" (${preset.players.length} players)?`,
          "Delete",
          true
        );
        if (ok) {
          this.#ctx.presets.remove(preset.id);
          sound.play("hide");
          this.#renderPresets();
        }
        return;
      }
      const loadBtn = e.target.closest(".preset-chip-load");
      if (!loadBtn) return;
      const preset = this.#ctx.presets.getById(loadBtn.dataset.id);
      if (!preset) return;
      this.#ctx.setup.players = preset.players.slice(0, MAX_PLAYERS);
      GameEngine.clampSetupRoles(this.#ctx.setup, true);
      this.#ctx.saveSetup();
      sound.play("add");
      this.#ctx.overlay.showToast(`Loaded "${preset.name}" (${preset.players.length} players)!`);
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

    d["toggle-wm-hint"].addEventListener("change", (e) => {
      this.#ctx.setup.whiteManHint = e.target.checked;
      sound.play(e.target.checked ? "toggleOn" : "toggleOff");
      this.#ctx.saveSetup();
    });

    d["toggle-mystery-mode"].addEventListener("change", (e) => {
      this.#ctx.setup.mysteryMode = e.target.checked;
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
          whiteManHint: Boolean(setup.whiteManHint),
          mysteryMode: Boolean(setup.mysteryMode),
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

      const actions = document.createElement("span");
      actions.className = "player-chip-actions";

      if (idx > 0) {
        const up = document.createElement("button");
        up.type = "button";
        up.className = "player-chip-move";
        up.dataset.index = String(idx);
        up.dataset.move = "-1";
        up.setAttribute("aria-label", `Move ${name} earlier`);
        up.textContent = "↑";
        actions.appendChild(up);
      }
      if (idx < n - 1) {
        const down = document.createElement("button");
        down.type = "button";
        down.className = "player-chip-move";
        down.dataset.index = String(idx);
        down.dataset.move = "1";
        down.setAttribute("aria-label", `Move ${name} later`);
        down.textContent = "↓";
        actions.appendChild(down);
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "player-chip-remove";
      btn.dataset.index = String(idx);
      btn.setAttribute("aria-label", `Remove ${name}`);
      btn.textContent = "×";
      actions.appendChild(btn);

      li.append(seat, span, actions);
      frag.appendChild(li);
    });
    d["setup-player-list"].replaceChildren(frag);
    d["btn-shuffle-seats"].hidden = n < 2;
    this.#renderPresets();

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

    const mwOn = d["toggle-mr-white"].checked;
    d["row-wm-hint"].hidden = !mwOn;
    d["toggle-wm-hint"].checked = mwOn && Boolean(setup.whiteManHint);

    const mysteryAllowed = n >= 5;
    d["toggle-mystery-mode"].checked = mysteryAllowed && Boolean(setup.mysteryMode);
    d["toggle-mystery-mode"].disabled = !mysteryAllowed;
    d["mystery-mode-hint"].textContent = mysteryAllowed
      ? "Randomize hidden role count so nobody can count"
      : "Needs at least 5 players";

    const mwCount = mwOn ? 1 : 0;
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
    } else if (d["toggle-mystery-mode"].checked) {
      d["setup-role-summary"].textContent = "Mystery Roles · Hidden Count";
    } else {
      d["setup-role-summary"].textContent = `${civCount} Civ · ${setup.impostorCount} Imp${mwCount ? " · 1 WhiteMan" : ""}`;
    }

    this.#updatePoolAndStart();
  }

  #renderPresets() {
    const d = this.#dom;
    const list = this.#ctx.presets.all;
    if (list.length === 0) {
      d["setup-presets-list"].replaceChildren();
      d["setup-presets-empty"].hidden = false;
      return;
    }
    d["setup-presets-empty"].hidden = true;
    const frag = document.createDocumentFragment();
    for (const preset of list) {
      const wrap = document.createElement("span");
      wrap.className = "preset-chip";

      const loadBtn = document.createElement("button");
      loadBtn.type = "button";
      loadBtn.className = "preset-chip-load";
      loadBtn.dataset.id = preset.id;
      loadBtn.textContent = `${preset.name} (${preset.players.length})`;

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "preset-chip-del";
      delBtn.dataset.id = preset.id;
      delBtn.setAttribute("aria-label", `Delete group ${preset.name}`);
      delBtn.textContent = "×";

      wrap.append(loadBtn, delBtn);
      frag.appendChild(wrap);
    }
    d["setup-presets-list"].replaceChildren(frag);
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
