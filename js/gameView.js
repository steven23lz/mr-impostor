/* ==========================================================================
   GameView — Reveal, Clues, Discussion, Group Elimination & Results Screens
   ========================================================================== */

import { cleanLabel, formatTime, roleClass, roleLabel } from "./utils.js";

export class GameView {
  #ctx;
  #dom = {};
  #selectedElimId = null;

  constructor(ctx) {
    this.#ctx = ctx;
    this.#cacheDOM();
    this.#bindEvents();
  }

  #cacheDOM() {
    const ids = [
      "reveal-cover", "reveal-progress", "reveal-player-name", "btn-reveal-show",
      "reveal-word-panel", "reveal-word-player", "reveal-secret-text", "btn-reveal-hide",
      "clues-subround", "clues-elims-badge", "clue-current-speaker", "clue-timer-box", "clue-timer-display",
      "btn-clue-timer-toggle", "clue-order-list", "btn-clue-next",
      "disc-timer-card", "disc-timer-display", "btn-disc-pause", "disc-alive-list", "btn-disc-vote", "btn-disc-skip",
      "disc-elims-badge",
      "vote-candidates", "btn-vote-confirm", "btn-vote-skip", "vote-alive-count", "vote-elims-badge",
      "disc-alive-count",
      "elim-heading", "elim-role", "elim-word-wrap", "elim-word", "elim-word-hidden-note",
      "elim-mrwhite-box", "form-mrwhite-guess", "input-mrwhite-guess",
      "elim-mrwhite-feedback", "btn-elim-continue",
      "results-winner-banner", "results-round-pill", "results-heading", "results-reason", "results-match-winner",
      "match-winner-title", "match-winner-sub", "results-civ-word", "results-imp-word",
      "results-roles-list", "results-target-pill", "results-scoreboard", "btn-next-round", "btn-end-game"
    ];
    for (const id of ids) this.#dom[id] = document.getElementById(id);
  }

  #bindEvents() {
    const d = this.#dom;
    const { engine, sound, timer, overlay } = this.#ctx;

    // Secret Reveal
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

    // Elimination & Mr. White Guess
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
      if (res.correct) {
        sound.play("win");
        sound.vibrate([60, 40, 120]);
      } else {
        sound.play("error");
        sound.vibrate(80);
      }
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

    // Results
    d["btn-next-round"].addEventListener("click", () => {
      const g = engine.state;
      if (!g || this.#ctx.isLocked()) return;
      this.#ctx.lock(350);

      const resetScores = d["btn-next-round"].dataset.resetScores === "true";
      const names = g.players.map((p) => p.name);
      const nextScores = {};
      for (const name of names) nextScores[name] = resetScores ? 0 : (g.scores[name] || 0);

      const nextStartOffset = resetScores
        ? 0
        : ((typeof g.roundStartOffset === "number" ? g.roundStartOffset : 0) + 1) % names.length;

      const res = engine.startRound({
        playerNames: names,
        scores: nextScores,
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

    // Leak-proof word privacy:
    // - Civilian eliminated: hide word so surviving Impostors / Mr. White never learn it.
    // - Impostor eliminated while another Impostor is still alive: hide word so remaining Impostors aren't tipped off.
    // - Last Impostor eliminated (0 Impostors left): reveal the Impostor's word!
    const remainingImpostors = this.#ctx.engine.getAlivePlayers().filter((p) => p.role === "impostor").length;
    if (player.role === "impostor" && remainingImpostors === 0) {
      d["elim-word-wrap"].hidden = false;
      d["elim-word"].textContent = player.word;
      d["elim-word-hidden-note"].hidden = true;
    } else if (player.role === "impostor") {
      d["elim-word-wrap"].hidden = true;
      d["elim-word-hidden-note"].textContent = `${remainingImpostors} Impostor${remainingImpostors === 1 ? " is" : "s are"} still hiding — word stays secret until all are caught.`;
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
    const mwFeedback = d["elim-mrwhite-feedback"];
    const continueBtn = d["btn-elim-continue"];

    if (player.role === "mrwhite" && !elim.mrWhiteGuessed) {
      mwBox.hidden = false;
      mwFeedback.hidden = true;
      continueBtn.hidden = true;
      d["input-mrwhite-guess"].value = "";
    } else if (player.role === "mrwhite" && elim.mrWhiteGuessed) {
      mwBox.hidden = true;
      mwFeedback.hidden = false;
      continueBtn.hidden = false;
      if (elim.mrWhiteGuessCorrect) {
        mwFeedback.className = "banner banner--success";
        mwFeedback.textContent = `Correct! "${elim.mrWhiteGuessText}" matches the Civilian word. Mr. White wins!`;
        continueBtn.textContent = "See Results";
      } else {
        mwFeedback.className = "banner banner--danger";
        mwFeedback.textContent = `Not quite! "${elim.mrWhiteGuessText}" is wrong.`;
        continueBtn.textContent = "Continue";
      }
    } else {
      mwBox.hidden = true;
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
  }
}
