/* ==========================================================================
   GameView — Reveal, Clues, Discussion, Group Elimination & Results Screens
   ========================================================================== */

import { MIN_PLAYERS, MAX_PLAYERS, cleanLabel, formatTime, roleClass, roleLabel } from "./utils.js";

export class GameView {
  #ctx;
  #dom = {};
  #selectedElimId = null;
  #holdSeenCurrent = false;
  #peekPlayerId = null;

  constructor(ctx) {
    this.#ctx = ctx;
    this.#cacheDOM();
    this.#bindEvents();
  }

  #cacheDOM() {
    const ids = [
      "reveal-cover", "reveal-progress", "reveal-pass-icon", "reveal-player-name",
      "reveal-hold-zone", "reveal-hold-caption", "reveal-hold-word", "reveal-hold-cat",
      "btn-reveal-hold", "btn-reveal-hold-next", "reveal-tap-zone", "btn-reveal-show",
      "reveal-word-panel", "reveal-word-player", "reveal-secret-text", "reveal-tap-cat", "btn-reveal-hide",
      "clues-subround", "clues-elims-badge", "clue-current-speaker", "clue-timer-box", "clue-timer-display",
      "btn-clue-timer-toggle", "btn-clue-peek", "clue-order-list", "btn-clue-next",
      "disc-timer-card", "disc-timer-display", "btn-disc-pause", "btn-disc-peek",
      "disc-alive-list", "btn-disc-vote", "btn-disc-skip", "disc-elims-badge", "disc-alive-count",
      "vote-candidates", "btn-vote-confirm", "btn-vote-skip", "vote-alive-count", "vote-elims-badge",
      "elim-heading", "elim-role", "elim-word-wrap", "elim-word", "elim-word-hidden-note",
      "elim-mrwhite-box", "form-mrwhite-guess", "input-mrwhite-guess",
      "elim-mrwhite-review", "elim-review-guess-text", "btn-mw-accept", "btn-mw-reject",
      "elim-mrwhite-feedback", "btn-elim-continue",
      "results-winner-banner", "results-round-pill", "results-heading", "results-reason", "results-match-winner",
      "match-winner-title", "match-winner-sub", "results-civ-word", "results-imp-word",
      "results-awards-card", "results-awards-list",
      "results-roles-list", "results-target-pill", "btn-edit-roster", "btn-copy-scoreboard",
      "results-scoreboard", "btn-next-round", "btn-end-game",
      "dialog-peek", "peek-pick-step", "peek-player-grid", "btn-peek-close-1",
      "peek-hold-step", "peek-hand-label", "peek-word-display", "peek-cat-hint",
      "btn-peek-hold", "btn-peek-back", "btn-peek-done",
      "dialog-roster", "form-roster-add", "input-roster-name", "roster-error", "roster-edit-list", "btn-roster-done"
    ];
    for (const id of ids) this.#dom[id] = document.getElementById(id);
  }

  #bindEvents() {
    const d = this.#dom;
    const { engine, sound, timer, overlay } = this.#ctx;

    // Anti-peek Press-and-Hold binder (iOS Safari, Android Chrome & keyboard safe)
    const bindHoldButton = (btn, onStart, onEnd) => {
      let active = false;
      const start = (e) => {
        if (e.type === "keydown" && e.key !== " " && e.key !== "Enter") return;
        if (e.type === "keydown") e.preventDefault();
        if (active) return;
        active = true;
        btn.classList.add("hold-btn--active");
        onStart();
      };
      const end = () => {
        if (!active) return;
        active = false;
        btn.classList.remove("hold-btn--active");
        onEnd();
      };
      btn.addEventListener("pointerdown", start);
      btn.addEventListener("pointerup", end);
      btn.addEventListener("pointerleave", end);
      btn.addEventListener("pointercancel", end);
      btn.addEventListener("keydown", start);
      btn.addEventListener("keyup", end);
      btn.addEventListener("blur", end);
      btn.addEventListener("contextmenu", (e) => e.preventDefault());
    };

    // Secret Reveal — Hold-to-Reveal Mode
    bindHoldButton(
      d["btn-reveal-hold"],
      () => {
        const g = engine.state;
        const player = g?.players[g.reveal.index];
        if (!player) return;
        this.#holdSeenCurrent = true;
        d["reveal-hold-caption"].textContent = "Your secret word";
        d["reveal-hold-word"].textContent = player.role === "mrwhite" ? "You have no word - bluff!" : player.word;
        d["reveal-hold-word"].classList.remove("secret-word--masked");
        const showHint = player.role === "mrwhite" && g.config.whiteManHint;
        d["reveal-hold-cat"].textContent = showHint ? `Category: ${g.category}` : "";
        d["reveal-hold-cat"].hidden = !showHint;
        d["btn-reveal-hold-next"].disabled = false;
        sound.unlock();
        sound.play("reveal");
        sound.vibrate(20);
      },
      () => {
        d["reveal-hold-caption"].textContent = this.#holdSeenCurrent ? "Hidden — Safe to Pass" : "Classified";
        d["reveal-hold-word"].textContent = this.#holdSeenCurrent ? "Hold again to re-check" : "Hold button to view";
        d["reveal-hold-word"].classList.add("secret-word--masked");
        d["reveal-hold-cat"].hidden = true;
      }
    );

    d["btn-reveal-hold-next"].addEventListener("click", () => {
      if (!engine.state || !this.#holdSeenCurrent || this.#ctx.isLocked()) return;
      this.#ctx.lock(340);
      this.#holdSeenCurrent = false;
      sound.play("hide");
      sound.vibrate(15);
      const next = engine.hideAndAdvanceReveal();
      if (next === "clues") {
        this.#ctx.navigateTo("clues");
      } else {
        this.renderReveal();
      }
    });

    // Secret Reveal — Classic Tap Mode
    d["btn-reveal-show"].addEventListener("click", () => {
      if (!engine.state || this.#ctx.isLocked()) return;
      this.#ctx.lock(340);
      engine.showCurrentRevealWord();
      sound.play("reveal");
      sound.vibrate(20);
      this.renderReveal();
    });

    d["btn-reveal-hide"].addEventListener("click", () => {
      if (!engine.state || this.#ctx.isLocked()) return;
      this.#ctx.lock(340);
      sound.play("hide");
      sound.vibrate(15);
      const next = engine.hideAndAdvanceReveal();
      if (next === "clues") {
        this.#ctx.navigateTo("clues");
      } else {
        this.renderReveal();
      }
    });

    // Forgot My Word? Private Peek Dialog
    const openPeekDialog = () => {
      if (!engine.state) return;
      sound.play("tap");
      this.#peekPlayerId = null;
      d["peek-pick-step"].hidden = false;
      d["peek-hold-step"].hidden = true;

      const frag = document.createDocumentFragment();
      for (const p of engine.getAlivePlayers()) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn--secondary btn--sm peek-player-btn";
        btn.dataset.id = p.id;
        btn.textContent = p.name;
        frag.appendChild(btn);
      }
      d["peek-player-grid"].replaceChildren(frag);
      d["dialog-peek"].showModal();
    };

    d["btn-clue-peek"].addEventListener("click", openPeekDialog);
    d["btn-disc-peek"].addEventListener("click", openPeekDialog);
    d["btn-peek-close-1"].addEventListener("click", () => { sound.play("tap"); d["dialog-peek"].close(); });
    d["btn-peek-done"].addEventListener("click", () => { sound.play("hide"); d["dialog-peek"].close(); });
    d["btn-peek-back"].addEventListener("click", () => {
      sound.play("tap");
      this.#peekPlayerId = null;
      d["peek-pick-step"].hidden = false;
      d["peek-hold-step"].hidden = true;
    });

    d["peek-player-grid"].addEventListener("click", (e) => {
      const btn = e.target.closest(".peek-player-btn");
      if (!btn) return;
      const player = engine.getPlayer(btn.dataset.id);
      if (!player) return;
      sound.play("tap");
      this.#peekPlayerId = player.id;
      d["peek-hand-label"].textContent = `Hand the phone to ${player.name}. Make sure nobody else is looking.`;
      d["peek-word-display"].textContent = "Hold button to peek";
      d["peek-word-display"].classList.add("secret-word--masked");
      d["peek-cat-hint"].hidden = true;
      d["peek-pick-step"].hidden = true;
      d["peek-hold-step"].hidden = false;
    });

    bindHoldButton(
      d["btn-peek-hold"],
      () => {
        const g = engine.state;
        const player = engine.getPlayer(this.#peekPlayerId);
        if (!g || !player) return;
        d["peek-word-display"].textContent = player.role === "mrwhite" ? "You have no word - bluff!" : player.word;
        d["peek-word-display"].classList.remove("secret-word--masked");
        const showHint = player.role === "mrwhite" && g.config.whiteManHint;
        d["peek-cat-hint"].textContent = showHint ? `Category: ${g.category}` : "";
        d["peek-cat-hint"].hidden = !showHint;
        sound.unlock();
        sound.play("reveal");
        sound.vibrate(15);
      },
      () => {
        d["peek-word-display"].textContent = "Hold button to peek";
        d["peek-word-display"].classList.add("secret-word--masked");
        d["peek-cat-hint"].hidden = true;
      }
    );

    // Clues
    d["btn-clue-next"].addEventListener("click", () => {
      if (!engine.state || this.#ctx.isLocked()) return;
      this.#ctx.lock(300);
      sound.play("next");
      sound.vibrate(15);
      const next = engine.advanceSpeaker();
      if (next === "discussion") {
        this.#ctx.navigateTo("discussion");
      } else {
        this.renderClues();
      }
    });

    d["btn-clue-timer-toggle"].addEventListener("click", () => {
      const paused = timer.togglePause();
      d["btn-clue-timer-toggle"].textContent = paused ? "Resume" : "Pause";
      sound.play("tap");
    });

    // Discussion
    d["btn-disc-pause"].addEventListener("click", () => {
      const paused = timer.togglePause();
      d["btn-disc-pause"].textContent = paused ? "Resume" : "Pause";
      sound.play("tap");
    });

    d["btn-disc-vote"].addEventListener("click", () => {
      if (!engine.state || this.#ctx.isLocked()) return;
      this.#ctx.lock(300);
      sound.play("next");
      sound.vibrate(20);
      engine.openEliminationPick();
      this.#ctx.navigateTo("vote");
    });

    const handleSkipElimination = () => {
      if (!engine.state || this.#ctx.isLocked()) return;
      this.#ctx.lock(340);
      this.#selectedElimId = null;
      sound.play("next");
      sound.vibrate(20);
      const next = engine.skipElimination();
      overlay.showToast("No one eliminated — starting next clue round!", 2000);
      this.#ctx.navigateTo(next);
    };

    d["btn-disc-skip"].addEventListener("click", handleSkipElimination);

    // Real-Life Group Vote -> Direct Player Pick with 2nd Confirmation
    d["vote-candidates"].addEventListener("click", (e) => {
      const btn = e.target.closest(".candidate-btn");
      if (!btn) return;
      sound.play("tap");
      this.#selectedElimId = btn.dataset.id;
      const target = engine.getPlayer(this.#selectedElimId);
      d["vote-candidates"].querySelectorAll(".candidate-btn").forEach((b) => {
        b.setAttribute("aria-checked", String(b.dataset.id === this.#selectedElimId));
      });
      d["btn-vote-confirm"].disabled = false;
      d["btn-vote-confirm"].textContent = target ? `Eliminate ${target.name}` : "Eliminate Selected";
    });

    d["btn-vote-confirm"].addEventListener("click", async () => {
      if (!engine.state || !this.#selectedElimId || this.#ctx.isLocked()) return;
      const target = engine.getPlayer(this.#selectedElimId);
      if (!target) return;

      sound.play("tap");
      const confirmed = await overlay.confirm(
        `Eliminate ${target.name}?`,
        `Are you sure your group wants to eliminate ${target.name}? This cannot be undone.`,
        `Eliminate ${target.name}`,
        true
      );
      if (!confirmed) return;

      this.#ctx.lock(340);
      const id = this.#selectedElimId;
      this.#selectedElimId = null;
      const eliminated = engine.eliminatePlayer(id);
      if (!eliminated) return;

      // Role-specific sound effect when revealing who was caught
      if (eliminated.role === "impostor") {
        sound.play("elimImpostor");
        sound.vibrate([70, 50, 70, 50, 140]);
      } else if (eliminated.role === "mrwhite") {
        sound.play("elimMrWhite");
        sound.vibrate([80, 60, 140]);
      } else {
        sound.play("elimCivilian");
        sound.vibrate([120, 70, 180]);
      }
      this.#ctx.navigateTo("elimination");
    });

    d["btn-vote-skip"].addEventListener("click", handleSkipElimination);

    // Elimination & WhiteMan Guess + Close-Guess Host Approval
    d["form-mrwhite-guess"].addEventListener("submit", (e) => {
      e.preventDefault();
      const input = d["input-mrwhite-guess"];
      const guess = cleanLabel(input.value);
      if (!guess) {
        input.focus();
        sound.play("error");
        overlay.showToast("Type your guess for the Civilian word!");
        return;
      }
      const res = engine.submitMrWhiteGuess(guess);
      if (!res) return;
      if (res.status === "exact_correct") {
        sound.play("winMrWhite");
        sound.vibrate([60, 40, 120]);
      } else {
        sound.play("tap");
      }
      this.renderElimination();
    });

    d["btn-mw-accept"].addEventListener("click", () => {
      const res = engine.resolveMrWhiteHostReview(true);
      if (!res) return;
      sound.play("winMrWhite");
      sound.vibrate([60, 40, 120]);
      this.renderElimination();
    });

    d["btn-mw-reject"].addEventListener("click", () => {
      const res = engine.resolveMrWhiteHostReview(false);
      if (!res) return;
      sound.play("error");
      sound.vibrate(80);
      this.renderElimination();
    });

    d["btn-elim-continue"].addEventListener("click", () => {
      if (!engine.state?.elimination || this.#ctx.isLocked()) return;
      this.#ctx.lock(320);
      const next = engine.evaluateAndAdvance(this.#ctx.settings.points);
      if (next === "results") {
        const winners = engine.state?.result?.winners || [];
        if (winners.includes("impostor")) {
          sound.play("winImpostor");
        } else if (winners.includes("mrwhite")) {
          sound.play("winMrWhite");
        } else {
          sound.play("winCivilian");
        }
        sound.vibrate([60, 50, 60, 50, 140]);
      } else {
        sound.play("next");
      }
      this.#ctx.navigateTo(next);
    });

    // Results — Copy Scoreboard & Edit Players Between Rounds
    d["btn-copy-scoreboard"].addEventListener("click", async () => {
      const text = engine.formatScoreboardText(Number(this.#ctx.settings.targetPoints) || 0);
      if (!text) return;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          const ta = document.createElement("textarea");
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        sound.play("add");
        overlay.showToast("Scoreboard copied for group chat!");
      } catch {
        overlay.showToast("Could not copy automatically.");
      }
    });

    d["btn-edit-roster"].addEventListener("click", () => {
      if (!engine.state) return;
      sound.play("tap");
      d["input-roster-name"].value = "";
      d["roster-error"].hidden = true;
      this.#renderRosterModal();
      d["dialog-roster"].showModal();
    });

    d["btn-roster-done"].addEventListener("click", () => {
      sound.play("tap");
      d["dialog-roster"].close();
      this.renderResults();
    });

    d["form-roster-add"].addEventListener("submit", (e) => {
      e.preventDefault();
      const g = engine.state;
      if (!g) return;
      const roster = (g.rosterNames || g.players.map((p) => p.name)).slice();
      const name = cleanLabel(d["input-roster-name"].value);

      if (!name) {
        d["roster-error"].textContent = "Enter a player name.";
        d["roster-error"].hidden = false;
        sound.play("error");
        return;
      }
      if (roster.length >= MAX_PLAYERS) {
        d["roster-error"].textContent = `Maximum of ${MAX_PLAYERS} players reached.`;
        d["roster-error"].hidden = false;
        sound.play("error");
        return;
      }
      if (roster.some((p) => p.toLowerCase() === name.toLowerCase())) {
        d["roster-error"].textContent = `"${name}" is already in the match.`;
        d["roster-error"].hidden = false;
        sound.play("error");
        return;
      }

      roster.push(name);
      engine.updateRosterBetweenRounds(roster);
      this.#ctx.setup.players = roster.slice();
      this.#ctx.saveSetup();
      d["input-roster-name"].value = "";
      d["roster-error"].hidden = true;
      sound.play("add");
      this.#renderRosterModal();
    });

    d["roster-edit-list"].addEventListener("click", (e) => {
      const btn = e.target.closest(".player-chip-remove");
      if (!btn || !engine.state) return;
      const g = engine.state;
      const roster = (g.rosterNames || g.players.map((p) => p.name)).slice();
      if (roster.length <= MIN_PLAYERS) {
        d["roster-error"].textContent = `At least ${MIN_PLAYERS} players are needed to play.`;
        d["roster-error"].hidden = false;
        sound.play("error");
        return;
      }
      const idx = Number(btn.dataset.index);
      if (Number.isNaN(idx)) return;
      roster.splice(idx, 1);
      engine.updateRosterBetweenRounds(roster);
      this.#ctx.setup.players = roster.slice();
      this.#ctx.saveSetup();
      d["roster-error"].hidden = true;
      sound.play("tap");
      this.#renderRosterModal();
    });

    // Results — Next Round
    d["btn-next-round"].addEventListener("click", () => {
      const g = engine.state;
      if (!g || this.#ctx.isLocked()) return;
      this.#ctx.lock(350);

      const resetScores = d["btn-next-round"].dataset.resetScores === "true";
      const names = (g.rosterNames && g.rosterNames.length >= MIN_PLAYERS)
        ? g.rosterNames.slice()
        : g.players.map((p) => p.name);
      const nextScores = {};
      for (const name of names) nextScores[name] = resetScores ? 0 : (g.scores[name] || 0);

      const nextStartOffset = resetScores
        ? 0
        : ((typeof g.roundStartOffset === "number" ? g.roundStartOffset : 0) + 1) % names.length;

      const res = engine.startRound({
        playerNames: names,
        scores: nextScores,
        stats: resetScores ? null : g.stats,
        roundNumber: resetScores ? 1 : g.roundNumber + 1,
        config: g.config,
        startOffset: nextStartOffset
      });

      if (!res.ok) {
        sound.play("error");
        overlay.showToast("No unplayed pairs left in this selection! Change categories or add custom words.");
        return;
      }
      sound.play("reveal");
      sound.vibrate(25);
      this.#ctx.navigateTo("reveal");
    });

    d["btn-end-game"].addEventListener("click", async () => {
      const ok = await overlay.confirm(
        "End this game?",
        "This will clear the current scoreboard and return to the Home screen.",
        "End Game",
        true
      );
      if (ok) {
        engine.endSession();
        sound.play("hide");
        this.#ctx.navigateTo("home");
      }
    });
  }

  renderReveal() {
    const g = this.#ctx.engine.state;
    if (!g) return;
    const player = g.players[g.reveal.index];
    if (!player) {
      this.#ctx.engine.startClueRound();
      this.#ctx.navigateTo("clues");
      return;
    }

    const d = this.#dom;
    const useHold = Boolean(this.#ctx.settings.holdToReveal);

    if (useHold) {
      this.#holdSeenCurrent = false;
      d["reveal-cover"].hidden = false;
      d["reveal-word-panel"].hidden = true;
      d["reveal-pass-icon"].hidden = true;
      d["reveal-hold-zone"].hidden = false;
      d["reveal-tap-zone"].hidden = true;
      d["reveal-progress"].textContent = `Player ${g.reveal.index + 1} of ${g.players.length}`;
      d["reveal-player-name"].textContent = player.name;
      d["reveal-hold-caption"].textContent = "Classified";
      d["reveal-hold-word"].textContent = "Hold button to view";
      d["reveal-hold-word"].classList.add("secret-word--masked");
      d["reveal-hold-cat"].hidden = true;
      d["btn-reveal-hold-next"].disabled = true;
      d["btn-reveal-hold-next"].textContent = g.reveal.index >= g.players.length - 1
        ? "Start Clue Round"
        : "Pass to Next Player";
      return;
    }

    d["reveal-pass-icon"].hidden = false;
    d["reveal-hold-zone"].hidden = true;
    d["reveal-tap-zone"].hidden = false;

    if (!g.reveal.wordVisible) {
      d["reveal-cover"].hidden = false;
      d["reveal-word-panel"].hidden = true;
      d["reveal-progress"].textContent = `Player ${g.reveal.index + 1} of ${g.players.length}`;
      d["reveal-player-name"].textContent = player.name;
    } else {
      d["reveal-cover"].hidden = true;
      d["reveal-word-panel"].hidden = false;
      d["reveal-word-player"].textContent = player.name;
      d["reveal-secret-text"].textContent = player.role === "mrwhite"
        ? "You have no word - bluff!"
        : player.word;
      const showHint = player.role === "mrwhite" && g.config.whiteManHint;
      d["reveal-tap-cat"].textContent = showHint ? `Category: ${g.category}` : "";
      d["reveal-tap-cat"].hidden = !showHint;
    }
  }

  #renderElimsBadge(badgeEl) {
    const g = this.#ctx.engine.state;
    const maxElims = Number(g?.config?.maxEliminations) || 0;
    if (!maxElims) {
      badgeEl.hidden = true;
      return;
    }
    const used = Number(g.eliminationsUsed) || 0;
    const left = Math.max(0, maxElims - used);
    badgeEl.textContent = `Elims left: ${left}/${maxElims}`;
    badgeEl.className = "pill " + (left <= 1 ? "pill--danger" : "pill--accent");
    badgeEl.hidden = false;
  }

  renderClues() {
    const g = this.#ctx.engine.state;
    if (!g) return;
    const d = this.#dom;
    const { order, speakerIndex } = g.clues;
    const current = this.#ctx.engine.getPlayer(order[speakerIndex]);

    d["clues-subround"].textContent = `Clue Round ${g.subRound}`;
    this.#renderElimsBadge(d["clues-elims-badge"]);
    d["clue-current-speaker"].textContent = current ? current.name : "";
    d["btn-clue-next"].textContent = speakerIndex >= order.length - 1
      ? "Finish Clues — Go to Discussion"
      : "Next Speaker";

    const frag = document.createDocumentFragment();
    let currentLi = null;
    order.forEach((id, idx) => {
      const p = this.#ctx.engine.getPlayer(id);
      if (!p) return;
      const li = document.createElement("li");
      li.className = "order-item" + (idx === speakerIndex ? " order-item--current" : idx < speakerIndex ? " order-item--done" : "");
      if (idx === speakerIndex) currentLi = li;
      const num = document.createElement("span");
      num.className = "order-num";
      num.textContent = String(idx + 1).padStart(2, "0");
      const name = document.createElement("span");
      name.className = "order-name";
      name.textContent = p.name;
      li.append(num, name);
      frag.appendChild(li);
    });
    d["clue-order-list"].replaceChildren(frag);
    if (currentLi) {
      currentLi.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }

    if (g.config.useClueTimer) {
      d["clue-timer-box"].hidden = false;
      d["btn-clue-timer-toggle"].textContent = "Pause";
      this.#ctx.timer.start(this.#ctx.settings.clueSeconds, {
        onTick: (secs, urgent) => {
          d["clue-timer-display"].textContent = formatTime(secs);
          d["clue-timer-display"].classList.toggle("timer-digits--urgent", urgent);
        },
        onUrgent: () => this.#ctx.sound.play("tick"),
        onExpire: () => {
          this.#ctx.sound.play("alarm");
          this.#ctx.sound.vibrate([120, 80, 120]);
          d["btn-clue-timer-toggle"].textContent = "Time's Up";
        }
      });
    } else {
      d["clue-timer-box"].hidden = true;
      this.#ctx.timer.stop();
    }
  }

  renderDiscussion() {
    const g = this.#ctx.engine.state;
    if (!g) return;
    const d = this.#dom;

    const alive = this.#ctx.engine.getAlivePlayers();
    d["disc-alive-count"].textContent = `${alive.length} Alive`;
    this.#renderElimsBadge(d["disc-elims-badge"]);
    const frag = document.createDocumentFragment();
    for (const p of alive) {
      const li = document.createElement("li");
      li.className = "alive-pill";
      li.textContent = p.name;
      frag.appendChild(li);
    }
    d["disc-alive-list"].replaceChildren(frag);

    if (g.config.useDiscussionTimer) {
      d["disc-timer-card"].hidden = false;
      d["btn-disc-vote"].textContent = "Skip — Choose Who to Eliminate";
      d["btn-disc-pause"].textContent = "Pause";
      this.#ctx.timer.start(this.#ctx.settings.discussionSeconds, {
        onTick: (secs, urgent) => {
          d["disc-timer-display"].textContent = formatTime(secs);
          d["disc-timer-display"].classList.toggle("timer-digits--urgent", urgent);
        },
        onUrgent: () => this.#ctx.sound.play("tick"),
        onExpire: () => {
          this.#ctx.sound.play("alarm");
          this.#ctx.sound.vibrate([120, 80, 120]);
          d["btn-disc-pause"].textContent = "Time's Up";
        }
      });
    } else {
      d["disc-timer-card"].hidden = true;
      d["btn-disc-vote"].textContent = "Choose Who to Eliminate";
      this.#ctx.timer.stop();
    }
  }

  renderVote() {
    const d = this.#dom;
    const alive = this.#ctx.engine.getAlivePlayers();
    this.#selectedElimId = null;
    d["vote-alive-count"].textContent = `${alive.length} Remaining`;
    this.#renderElimsBadge(d["vote-elims-badge"]);
    d["btn-vote-confirm"].disabled = true;
    d["btn-vote-confirm"].textContent = "Eliminate Selected";

    const frag = document.createDocumentFragment();
    alive.forEach((cand, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "candidate-btn";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", "false");
      btn.dataset.id = cand.id;

      const seat = document.createElement("span");
      seat.className = "candidate-seat";
      seat.textContent = String(idx + 1).padStart(2, "0");

      const nameSpan = document.createElement("span");
      nameSpan.className = "candidate-name";
      nameSpan.textContent = cand.name;

      const radio = document.createElement("span");
      radio.className = "candidate-radio";
      radio.setAttribute("aria-hidden", "true");

      btn.append(seat, nameSpan, radio);
      frag.appendChild(btn);
    });
    d["vote-candidates"].replaceChildren(frag);
  }

  renderElimination() {
    const elim = this.#ctx.engine.state?.elimination;
    if (!elim) return;
    const player = this.#ctx.engine.getPlayer(elim.playerId);
    if (!player) return;
    const d = this.#dom;

    d["elim-heading"].textContent = `${player.name} was eliminated!`;
    d["elim-role"].textContent = roleLabel(player.role);
    d["elim-role"].className = "outcome-role " + roleClass(player.role);

    const g = this.#ctx.engine.state;
    const remainingImpostors = this.#ctx.engine.getAlivePlayers().filter((p) => p.role === "impostor").length;
    if (player.role === "impostor" && remainingImpostors === 0) {
      d["elim-word-wrap"].hidden = false;
      d["elim-word"].textContent = player.word;
      d["elim-word-hidden-note"].hidden = true;
    } else if (player.role === "impostor") {
      d["elim-word-wrap"].hidden = true;
      d["elim-word-hidden-note"].textContent = g.config.mysteryMode
        ? "Hidden roles may still remain — word stays secret until all Impostors are caught."
        : `${remainingImpostors} Impostor${remainingImpostors === 1 ? " is" : "s are"} still hiding — word stays secret until all are caught.`;
      d["elim-word-hidden-note"].hidden = false;
    } else if (player.role === "civilian") {
      d["elim-word-wrap"].hidden = true;
      d["elim-word-hidden-note"].textContent = "Civilian word stays hidden until the round ends.";
      d["elim-word-hidden-note"].hidden = false;
    } else {
      d["elim-word-wrap"].hidden = true;
      d["elim-word-hidden-note"].hidden = true;
    }

    const mwBox = d["elim-mrwhite-box"];
    const mwReview = d["elim-mrwhite-review"];
    const mwFeedback = d["elim-mrwhite-feedback"];
    const continueBtn = d["btn-elim-continue"];

    if (player.role === "mrwhite" && elim.pendingHostReview) {
      mwBox.hidden = true;
      mwReview.hidden = false;
      mwFeedback.hidden = true;
      continueBtn.hidden = true;
      d["elim-review-guess-text"].textContent = `"${elim.mrWhiteGuessText}"`;
    } else if (player.role === "mrwhite" && !elim.mrWhiteGuessed) {
      mwBox.hidden = false;
      mwReview.hidden = true;
      mwFeedback.hidden = true;
      continueBtn.hidden = true;
      d["input-mrwhite-guess"].value = "";
    } else if (player.role === "mrwhite" && elim.mrWhiteGuessed) {
      mwBox.hidden = true;
      mwReview.hidden = true;
      mwFeedback.hidden = false;
      continueBtn.hidden = false;
      if (elim.mrWhiteGuessCorrect) {
        mwFeedback.className = "banner banner--success";
        mwFeedback.textContent = `Correct! "${elim.mrWhiteGuessText}" counted as the Civilian word. WhiteMan wins!`;
        continueBtn.textContent = "See Results";
      } else {
        mwFeedback.className = "banner banner--danger";
        mwFeedback.textContent = `Not quite! "${elim.mrWhiteGuessText}" was ruled wrong.`;
        continueBtn.textContent = "Continue";
      }
    } else {
      mwBox.hidden = true;
      mwReview.hidden = true;
      mwFeedback.hidden = true;
      continueBtn.hidden = false;
      continueBtn.textContent = "Continue";
    }
  }

  renderResults() {
    const g = this.#ctx.engine.state;
    if (!g?.result) return;
    const res = g.result;
    const d = this.#dom;

    const banner = d["results-winner-banner"];
    banner.className = "winner-hero winner-hero--animate " + (
      res.winners.includes("impostor")
        ? "winner-hero--imp"
        : res.winners.includes("mrwhite")
          ? "winner-hero--mw"
          : "winner-hero--civ"
    );

    d["results-round-pill"].textContent = `Round ${g.roundNumber} Complete`;
    d["results-heading"].textContent = res.title;
    d["results-reason"].textContent = res.reason;
    d["results-civ-word"].textContent = g.civilianWord;
    d["results-imp-word"].textContent = g.impostorWord;

    const rolesFrag = document.createDocumentFragment();
    g.players.forEach((p, idx) => {
      const li = document.createElement("li");
      li.className = "result-row result-row--reveal";
      li.style.setProperty("--reveal-delay", `${Math.min(idx * 45, 360)}ms`);
      const main = document.createElement("div");
      main.className = "result-main";
      const nameLine = document.createElement("span");
      nameLine.className = "result-name";
      nameLine.textContent = p.name + (p.alive ? "" : " (Eliminated)");
      const meta = document.createElement("span");
      meta.className = "result-meta";
      const rSpan = document.createElement("strong");
      rSpan.className = roleClass(p.role);
      rSpan.textContent = roleLabel(p.role);
      meta.append(rSpan, document.createTextNode(p.role === "mrwhite" ? " · No word" : ` · ${p.word}`));
      main.append(nameLine, meta);

      const gain = res.earned[p.name] || 0;
      const ptsEl = document.createElement("span");
      ptsEl.className = "result-pts" + (gain > 0 ? " result-pts--gain" : "");
      ptsEl.textContent = `+${gain}`;
      li.append(main, ptsEl);
      rolesFrag.appendChild(li);
    });
    d["results-roles-list"].replaceChildren(rolesFrag);

    const sorted = Object.entries(g.scores)
      .map(([name, score]) => ({ name, score }))
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

    const topScore = sorted.length > 0 ? sorted[0].score : 0;
    const target = Number(this.#ctx.settings.targetPoints) || 0;

    if (target > 0) {
      d["results-target-pill"].textContent = `First to ${target}`;
      d["results-target-pill"].hidden = false;
    } else {
      d["results-target-pill"].hidden = true;
    }

    const sbFrag = document.createDocumentFragment();
    sorted.forEach((entry, idx) => {
      const li = document.createElement("li");
      li.className = "score-row" + (entry.score === topScore && topScore > 0 ? " score-row--leader" : "");
      const rank = document.createElement("span");
      rank.className = "score-rank";
      rank.textContent = String(idx + 1);
      const name = document.createElement("span");
      name.className = "score-name";
      name.textContent = entry.name;
      const total = document.createElement("span");
      total.className = "score-total";
      total.textContent = `${entry.score} pts`;
      li.append(rank, name, total);
      sbFrag.appendChild(li);
    });
    d["results-scoreboard"].replaceChildren(sbFrag);

    const matchReached = target > 0 && topScore >= target;
    if (matchReached) {
      const champs = sorted.filter((s) => s.score === topScore).map((s) => s.name);
      d["results-match-winner"].hidden = false;
      d["match-winner-title"].textContent = champs.length > 1
        ? `${champs.join(" & ")} Win the Match!`
        : `${champs[0]} Wins the Match!`;
      d["match-winner-sub"].textContent = `Reached the ${target}-point target with ${topScore} points.`;
      d["btn-next-round"].textContent = "New Match (Reset Scores)";
      d["btn-next-round"].dataset.resetScores = "true";
    } else {
      d["results-match-winner"].hidden = true;
      d["btn-next-round"].textContent = "Next Round";
      d["btn-next-round"].dataset.resetScores = "false";
    }

    // Session Awards (shown from Round 2 onward or when Match Target reached)
    const awards = this.#ctx.engine.getSessionAwards();
    const showAwards = awards.length > 0 && (g.roundNumber >= 2 || matchReached);
    d["results-awards-card"].hidden = !showAwards;
    if (showAwards) {
      const aFrag = document.createDocumentFragment();
      for (const a of awards) {
        const li = document.createElement("li");
        li.className = "award-tile";
        const t = document.createElement("span");
        t.className = "award-title";
        t.textContent = a.title;
        const p = document.createElement("strong");
        p.className = "award-player";
        p.textContent = a.player;
        const det = document.createElement("span");
        det.className = "award-detail";
        det.textContent = a.detail;
        li.append(t, p, det);
        aFrag.appendChild(li);
      }
      d["results-awards-list"].replaceChildren(aFrag);
    }
  }

  #renderRosterModal() {
    const g = this.#ctx.engine.state;
    if (!g) return;
    const d = this.#dom;
    const roster = g.rosterNames || g.players.map((p) => p.name);
    const frag = document.createDocumentFragment();
    roster.forEach((name, idx) => {
      const li = document.createElement("li");
      li.className = "player-chip";
      const seat = document.createElement("span");
      seat.className = "player-seat";
      seat.textContent = String(idx + 1).padStart(2, "0");
      const span = document.createElement("span");
      span.className = "player-chip-name";
      span.textContent = `${name} (${g.scores[name] || 0})`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "player-chip-remove";
      btn.dataset.index = String(idx);
      btn.setAttribute("aria-label", `Remove ${name}`);
      btn.textContent = "×";
      li.append(seat, span, btn);
      frag.appendChild(li);
    });
    d["roster-edit-list"].replaceChildren(frag);
  }
}
