/* ==========================================================================
   GameEngine — Pure Domain Rules (3–20 Players, Real-Life Group Elimination)
   Zero DOM coupling; manages state, roles, clues, elimination, and scoring.
   ========================================================================== */

import { StorageService } from "./storage.js";
import { MIN_PLAYERS, cleanLabel, normalizeText, shuffle } from "./utils.js";

export class GameEngine {
  static GAME_PHASES = new Set([
    "reveal",
    "clues",
    "discussion",
    "vote",
    "elimination",
    "results"
  ]);

  #storage;
  #wordBank;
  #state = null;
  #playerMap = new Map();

  constructor(storage, wordBank) {
    this.#storage = storage;
    this.#wordBank = wordBank;
    this.reload();
  }

  get state() {
    return this.#state;
  }

  get isActive() {
    return Boolean(this.#state && GameEngine.GAME_PHASES.has(this.#state.phase));
  }

  static roleBracket(n) {
    if (n < 3) return 0;
    if (n <= 4) return 1;
    if (n <= 6) return 2;
    if (n <= 9) return 3;
    if (n <= 11) return 4;
    if (n <= 15) return 5;
    if (n <= 18) return 6;
    return 7;
  }

  static getDefaultRoleConfig(n) {
    if (n <= 6) return { impostorCount: 1, includeMrWhite: false };
    if (n <= 9) return { impostorCount: 2, includeMrWhite: false };
    if (n <= 11) return { impostorCount: 2, includeMrWhite: true };
    if (n <= 15) return { impostorCount: 3, includeMrWhite: true };
    if (n <= 18) return { impostorCount: 4, includeMrWhite: true };
    return { impostorCount: 5, includeMrWhite: true };
  }

  static getMaxNonCivilians(n) {
    return Math.max(0, Math.floor((n - 1) / 2));
  }

  static clampSetupRoles(setup, applyDefaultsOnBracketChange) {
    const n = setup.players.length;
    if (applyDefaultsOnBracketChange && n >= MIN_PLAYERS) {
      if (GameEngine.roleBracket(setup.lastPlayerCount) !== GameEngine.roleBracket(n)) {
        const def = GameEngine.getDefaultRoleConfig(n);
        setup.impostorCount = def.impostorCount;
        setup.includeMrWhite = def.includeMrWhite;
      }
      setup.lastPlayerCount = n;
    }

    if (n < MIN_PLAYERS) {
      setup.impostorCount = 1;
      setup.includeMrWhite = false;
      return;
    }

    const maxNonCiv = GameEngine.getMaxNonCivilians(n);
    if (maxNonCiv < 2) {
      setup.includeMrWhite = false;
      setup.impostorCount = 1;
      return;
    }

    const mw = setup.includeMrWhite ? 1 : 0;
    const maxImp = Math.max(1, maxNonCiv - mw);
    setup.impostorCount = Math.min(Math.max(1, setup.impostorCount), maxImp);

    // Clamp custom elimination limit to valid range (0 = Off, max = n - 2)
    const maxAllowedElims = Math.max(0, n - 2);
    const curElims = Number(setup.maxEliminations) || 0;
    setup.maxEliminations = Math.min(Math.max(0, curElims), maxAllowedElims);
  }

  reload() {
    const saved = this.#storage.getJSON(StorageService.KEYS.GAME, null);
    if (saved && Array.isArray(saved.players) && saved.players.length >= MIN_PLAYERS) {
      this.#state = saved;
      this.#rebuildPlayerMap();
    } else {
      this.#state = null;
      this.#playerMap.clear();
    }
  }

  restoreSafeOnReload() {
    if (!this.isActive) return null;
    if (this.#state.phase === "reveal" && this.#state.reveal) {
      this.#state.reveal.wordVisible = false;
    }
    this.#persist();
    return this.#state.phase;
  }

  #rebuildPlayerMap() {
    this.#playerMap.clear();
    if (!this.#state) return;
    for (const p of this.#state.players) this.#playerMap.set(p.id, p);
  }

  #persist() {
    if (!this.#state) {
      this.#storage.remove(StorageService.KEYS.GAME);
    } else {
      this.#storage.setJSON(StorageService.KEYS.GAME, this.#state);
    }
  }

  getPlayer(id) {
    return this.#playerMap.get(id) || null;
  }

  getAlivePlayers() {
    return this.#state ? this.#state.players.filter((p) => p.alive) : [];
  }

  endSession() {
    this.#state = null;
    this.#playerMap.clear();
    this.#persist();
  }

  startRound({ playerNames, scores, roundNumber, config, startOffset = 0 }) {
    const pair = this.#wordBank.pickNextPair(config.categories, config.difficulty);
    if (!pair) return { ok: false, exhausted: true };

    const n = playerNames.length;
    const mwCount = config.includeMrWhite && n >= 5 ? 1 : 0;
    const maxImp = Math.max(1, GameEngine.getMaxNonCivilians(n) - mwCount);
    const impCount = Math.min(Math.max(1, config.impostorCount), maxImp);
    const civCount = n - impCount - mwCount;

    const roles = [];
    for (let i = 0; i < civCount; i++) roles.push("civilian");
    for (let i = 0; i < impCount; i++) roles.push("impostor");
    for (let i = 0; i < mwCount; i++) roles.push("mrwhite");
    const shuffledRoles = shuffle(roles);

    const players = playerNames.map((name, idx) => {
      const role = shuffledRoles[idx];
      return {
        id: `p_${idx}`,
        name,
        role,
        word: role === "civilian" ? pair.civilianWord : role === "impostor" ? pair.impostorWord : "",
        alive: true
      };
    });

    const normalizedStart = ((startOffset % n) + n) % n;
    const maxAllowedElims = Math.max(0, n - 2);
    const maxElims = Math.min(Math.max(0, Number(config.maxEliminations) || 0), maxAllowedElims);

    this.#state = {
      phase: "reveal",
      roundNumber,
      subRound: 1,
      eliminationsUsed: 0,
      roundStartOffset: normalizedStart,
      clueStartCursor: normalizedStart,
      lastStarterIndex: normalizedStart,
      config: { ...config, maxEliminations: maxElims },
      scores,
      civilianWord: pair.civilianWord,
      impostorWord: pair.impostorWord,
      category: pair.category,
      difficulty: pair.difficulty,
      players,
      reveal: { index: 0, wordVisible: false },
      clues: { order: [], speakerIndex: 0 },
      elimination: null,
      result: null,
      roundScored: false
    };

    this.#rebuildPlayerMap();
    this.#persist();
    return { ok: true };
  }

  showCurrentRevealWord() {
    if (!this.#state) return;
    this.#state.reveal.wordVisible = true;
    this.#persist();
  }

  hideAndAdvanceReveal() {
    if (!this.#state) return "home";
    this.#state.reveal.wordVisible = false;
    this.#state.reveal.index += 1;
    if (this.#state.reveal.index >= this.#state.players.length) {
      return this.startClueRound();
    }
    this.#persist();
    return "reveal";
  }

  // Rotating speaking order: walks circularly from clueStartCursor so the starting player rotates each clue round.
  // On Clue Round 1, Mr. White never speaks 1st (shifts forward by 1 seat so they hear at least one clue first).
  startClueRound(advanceRotation = false) {
    const players = this.#state.players;
    const n = players.length;

    if (advanceRotation) {
      const prevStarter = typeof this.#state.lastStarterIndex === "number" ? this.#state.lastStarterIndex : 0;
      this.#state.clueStartCursor = (prevStarter + 1) % n;
    }

    let start = typeof this.#state.clueStartCursor === "number" ? this.#state.clueStartCursor : 0;
    if (this.#state.subRound === 1) {
      for (let shift = 0; shift < n; shift++) {
        const candidateIdx = (start + shift) % n;
        if (players[candidateIdx].alive && players[candidateIdx].role !== "mrwhite") {
          start = candidateIdx;
          break;
        }
      }
    }

    const order = [];
    let firstAliveIdx = start;

    for (let offset = 0; offset < n; offset++) {
      const idx = (start + offset) % n;
      if (players[idx].alive) {
        if (order.length === 0) firstAliveIdx = idx;
        order.push(players[idx].id);
      }
    }

    this.#state.lastStarterIndex = firstAliveIdx;
    this.#state.phase = "clues";
    this.#state.clues = {
      order,
      speakerIndex: 0
    };
    this.#persist();
    return "clues";
  }

  advanceSpeaker() {
    if (!this.#state) return "home";
    if (this.#state.clues.speakerIndex < this.#state.clues.order.length - 1) {
      this.#state.clues.speakerIndex += 1;
      this.#persist();
      return "clues";
    }
    this.#state.phase = "discussion";
    this.#persist();
    return "discussion";
  }

  openEliminationPick() {
    this.#state.phase = "vote";
    this.#persist();
    return "vote";
  }

  // Real-life group vote: host directly selects the voted-out player
  eliminatePlayer(playerId) {
    const target = this.getPlayer(playerId);
    if (!target || !target.alive) return null;

    target.alive = false;
    this.#state.eliminationsUsed = (this.#state.eliminationsUsed || 0) + 1;
    this.#state.phase = "elimination";
    this.#state.elimination = {
      playerId: target.id,
      mrWhiteGuessed: false,
      mrWhiteGuessText: "",
      mrWhiteGuessCorrect: false
    };
    this.#persist();
    return target;
  }

  // Group decides not to eliminate anyone -> rotate starting speaker & start next clue round
  skipElimination() {
    if (!this.#state) return "home";
    this.#state.subRound += 1;
    this.#state.elimination = null;
    return this.startClueRound(true);
  }

  submitMrWhiteGuess(rawGuess) {
    const elim = this.#state?.elimination;
    if (!elim || elim.mrWhiteGuessed) return null;

    const guess = cleanLabel(rawGuess);
    const correct = normalizeText(guess) === normalizeText(this.#state.civilianWord);
    elim.mrWhiteGuessed = true;
    elim.mrWhiteGuessText = guess;
    elim.mrWhiteGuessCorrect = correct;
    this.#persist();
    return { correct };
  }

  evaluateAndAdvance(pointValues) {
    const elim = this.#state.elimination;
    const alive = this.getAlivePlayers();
    const aliveCivilians = alive.filter((p) => p.role === "civilian");
    const aliveImpostors = alive.filter((p) => p.role === "impostor");
    const aliveMrWhite = alive.filter((p) => p.role === "mrwhite");
    const maxElims = Number(this.#state.config?.maxEliminations) || 0;
    const elimsUsed = Number(this.#state.eliminationsUsed) || 0;

    if (elim?.mrWhiteGuessCorrect) {
      return this.#finalizeRound({
        title: "Mr. White Wins!",
        reason: "Mr. White guessed the Civilian word when caught!",
        winners: ["mrwhite"],
        mrWhiteWinType: "guess"
      }, pointValues);
    }

    if (aliveImpostors.length === 0 && aliveMrWhite.length === 0) {
      return this.#finalizeRound({
        title: "Civilians Win!",
        reason: "All Impostors and Mr. White have been eliminated.",
        winners: ["civilian"]
      }, pointValues);
    }

    // Custom Max Eliminations limit reached while hidden roles still survive
    if (maxElims > 0 && elimsUsed >= maxElims) {
      if (aliveImpostors.length > 0 && aliveMrWhite.length > 0) {
        return this.#finalizeRound({
          title: "Impostor & Mr. White Win!",
          reason: `Survived all ${maxElims} eliminations without being caught!`,
          winners: ["impostor", "mrwhite"],
          mrWhiteWinType: "survive"
        }, pointValues);
      }
      if (aliveImpostors.length > 0) {
        return this.#finalizeRound({
          title: aliveImpostors.length > 1 ? "Impostors Win!" : "Impostor Wins!",
          reason: `Civilians used all ${maxElims} eliminations — the Impostor escaped!`,
          winners: ["impostor"]
        }, pointValues);
      }
      if (aliveMrWhite.length > 0) {
        return this.#finalizeRound({
          title: "Mr. White Wins!",
          reason: `Mr. White survived all ${maxElims} eliminations!`,
          winners: ["mrwhite"],
          mrWhiteWinType: "survive"
        }, pointValues);
      }
    }

    // Classic Final 2 OR mathematically unwinnable multi-impostor endgame (0 Civilians, or 1 Civilian vs 2+ Impostors)
    const unwinnableForCivs =
      alive.length <= 2 ||
      aliveCivilians.length === 0 ||
      (aliveCivilians.length <= 1 && aliveImpostors.length >= 2);

    if (unwinnableForCivs) {
      const endgameMsg = alive.length <= 2
        ? "survived to the final 2 players!"
        : "outnumbered the remaining Civilians!";

      if (aliveImpostors.length > 0 && aliveMrWhite.length > 0) {
        return this.#finalizeRound({
          title: "Impostor & Mr. White Win!",
          reason: `Both an Impostor and Mr. White ${endgameMsg}`,
          winners: ["impostor", "mrwhite"],
          mrWhiteWinType: "survive"
        }, pointValues);
      }
      if (aliveImpostors.length > 0) {
        return this.#finalizeRound({
          title: aliveImpostors.length > 1 ? "Impostors Win!" : "Impostor Wins!",
          reason: `${aliveImpostors.length > 1 ? "The Impostors" : "An Impostor"} ${endgameMsg}`,
          winners: ["impostor"]
        }, pointValues);
      }
      if (aliveMrWhite.length > 0) {
        return this.#finalizeRound({
          title: "Mr. White Wins!",
          reason: `Mr. White ${endgameMsg}`,
          winners: ["mrwhite"],
          mrWhiteWinType: "survive"
        }, pointValues);
      }
    }

    this.#state.subRound += 1;
    this.#state.elimination = null;
    return this.startClueRound(true);
  }

  #finalizeRound(outcome, pts) {
    const earned = {};
    for (const p of this.#state.players) {
      let delta = 0;
      if (p.role === "civilian" && outcome.winners.includes("civilian")) {
        delta = Number(pts.civilianWin) || 0;
      } else if (p.role === "impostor" && outcome.winners.includes("impostor")) {
        delta = Number(pts.impostorWin) || 0;
      } else if (p.role === "mrwhite" && outcome.winners.includes("mrwhite")) {
        delta = outcome.mrWhiteWinType === "guess"
          ? (Number(pts.mrWhiteGuess) || 0)
          : (Number(pts.mrWhiteSurvive) || 0);
      }
      earned[p.name] = delta;
      if (!this.#state.roundScored) {
        this.#state.scores[p.name] = (this.#state.scores[p.name] || 0) + delta;
      }
    }

    this.#state.roundScored = true;
    this.#state.phase = "results";
    this.#state.result = {
      title: outcome.title,
      reason: outcome.reason,
      winners: outcome.winners,
      earned
    };
    this.#persist();
    return "results";
  }
}
