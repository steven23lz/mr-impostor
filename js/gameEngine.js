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

  startRound({ playerNames, scores, stats = null, roundNumber, config, startOffset = 0 }) {
    const pair = this.#wordBank.pickNextPair(config.categories, config.difficulty);
    if (!pair) return { ok: false, exhausted: true };

    const n = playerNames.length;
    const maxNonCiv = GameEngine.getMaxNonCivilians(n);
    const mwAllowed = n >= 5;
    let mwCount = config.includeMrWhite && mwAllowed ? 1 : 0;
    const maxImp = Math.max(1, maxNonCiv - mwCount);
    let impCount = Math.min(Math.max(1, config.impostorCount), maxImp);

    // Mystery Mode: randomize hidden role count within safe Civilian-majority bounds
    if (config.mysteryMode && maxNonCiv >= 2) {
      if (config.includeMrWhite && mwAllowed) {
        mwCount = Math.random() < 0.5 ? 1 : 0;
      }
      const allowedMaxImp = Math.max(1, maxNonCiv - mwCount);
      const minImp = Math.max(1, impCount - 1);
      const highImp = Math.min(allowedMaxImp, impCount + 1);
      impCount = minImp + Math.floor(Math.random() * (highImp - minImp + 1));
    }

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

    const cleanStats = {};
    for (const name of playerNames) {
      const prev = stats?.[name];
      cleanStats[name] = prev
        ? { ...prev }
        : { civWins: 0, impWins: 0, mwWins: 0, mwGuesses: 0, rounds: 0, streak: 0, bestStreak: 0 };
    }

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
      rosterNames: playerNames.slice(),
      config: {
        ...config,
        maxEliminations: maxElims,
        whiteManHint: Boolean(config.whiteManHint),
        mysteryMode: Boolean(config.mysteryMode)
      },
      scores,
      stats: cleanStats,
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
  // On Clue Round 1, WhiteMan never speaks 1st (shifts forward by 1 seat so they hear at least one clue first).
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
      pendingHostReview: false,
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
    if (!elim || elim.mrWhiteGuessed || elim.pendingHostReview) return null;

    const guess = cleanLabel(rawGuess);
    const exactMatch = normalizeText(guess) === normalizeText(this.#state.civilianWord);
    elim.mrWhiteGuessText = guess;

    if (exactMatch) {
      elim.mrWhiteGuessed = true;
      elim.pendingHostReview = false;
      elim.mrWhiteGuessCorrect = true;
      this.#persist();
      return { status: "exact_correct", correct: true };
    }

    // Not an exact match -> let the group approve close spellings/plurals without revealing the Civilian word
    elim.pendingHostReview = true;
    elim.mrWhiteGuessed = false;
    elim.mrWhiteGuessCorrect = false;
    this.#persist();
    return { status: "needs_review", correct: false };
  }

  resolveMrWhiteHostReview(accepted) {
    const elim = this.#state?.elimination;
    if (!elim || !elim.pendingHostReview) return null;
    elim.pendingHostReview = false;
    elim.mrWhiteGuessed = true;
    elim.mrWhiteGuessCorrect = Boolean(accepted);
    this.#persist();
    return { correct: elim.mrWhiteGuessCorrect };
  }

  // Edit active session roster between rounds without wiping the scoreboard
  updateRosterBetweenRounds(newPlayerNames) {
    if (!this.#state || !Array.isArray(newPlayerNames) || newPlayerNames.length < MIN_PLAYERS) return false;
    const nextScores = {};
    const nextStats = {};
    const prevScores = this.#state.scores || {};
    const prevStats = this.#state.stats || {};

    for (const name of newPlayerNames) {
      nextScores[name] = typeof prevScores[name] === "number" ? prevScores[name] : 0;
      nextStats[name] = prevStats[name]
        ? { ...prevStats[name] }
        : { civWins: 0, impWins: 0, mwWins: 0, mwGuesses: 0, rounds: 0, streak: 0, bestStreak: 0 };
    }

    this.#state.rosterNames = newPlayerNames.slice();
    this.#state.scores = nextScores;
    this.#state.stats = nextStats;

    // Re-clamp role counts to preserve Civilian majority for the updated player count
    const temp = {
      players: newPlayerNames,
      impostorCount: this.#state.config.impostorCount,
      includeMrWhite: this.#state.config.includeMrWhite,
      maxEliminations: this.#state.config.maxEliminations || 0,
      lastPlayerCount: newPlayerNames.length
    };
    GameEngine.clampSetupRoles(temp, false);
    this.#state.config.impostorCount = temp.impostorCount;
    this.#state.config.includeMrWhite = temp.includeMrWhite;
    this.#state.config.maxEliminations = temp.maxEliminations;

    this.#persist();
    return true;
  }

  getSessionAwards() {
    const stats = this.#state?.stats;
    if (!stats) return [];

    const entries = Object.entries(stats);
    const awards = [];
    const pickTop = (field, minVal) => {
      let bestVal = minVal - 1;
      let winners = [];
      for (const [name, s] of entries) {
        const v = Number(s[field]) || 0;
        if (v >= minVal && v > bestVal) {
          bestVal = v;
          winners = [name];
        } else if (v >= minVal && v === bestVal) {
          winners.push(name);
        }
      }
      return winners.length > 0 ? { names: winners.join(" & "), count: bestVal } : null;
    };

    const imp = pickTop("impWins", 1);
    if (imp) awards.push({ title: "Master Impostor", player: imp.names, detail: `${imp.count} Impostor win${imp.count === 1 ? "" : "s"}` });

    const civ = pickTop("civWins", 1);
    if (civ) awards.push({ title: "Sharpest Detective", player: civ.names, detail: `${civ.count} Civilian win${civ.count === 1 ? "" : "s"}` });

    const mw = pickTop("mwWins", 1);
    if (mw) awards.push({ title: "Smooth Bluffer", player: mw.names, detail: `${mw.count} WhiteMan win${mw.count === 1 ? "" : "s"}` });

    const streak = pickTop("bestStreak", 2);
    if (streak) awards.push({ title: "On Fire", player: streak.names, detail: `${streak.count}-round win streak` });

    return awards;
  }

  formatScoreboardText(targetPoints = 0) {
    if (!this.#state) return "";
    const sorted = Object.entries(this.#state.scores)
      .map(([name, score]) => ({ name, score }))
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

    const lines = [
      `Mr. Impostor — After Round ${this.#state.roundNumber}${targetPoints > 0 ? ` (First to ${targetPoints})` : ""}`,
      ""
    ];
    sorted.forEach((e, i) => {
      lines.push(`${i + 1}. ${e.name} — ${e.score} pts`);
    });

    const awards = this.getSessionAwards();
    if (awards.length > 0 && this.#state.roundNumber >= 2) {
      lines.push("", "Session Awards:");
      awards.forEach((a) => lines.push(`- ${a.title}: ${a.player} (${a.detail})`));
    }
    return lines.join("\n");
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
        title: "WhiteMan Wins!",
        reason: "WhiteMan guessed the Civilian word when caught!",
        winners: ["mrwhite"],
        mrWhiteWinType: "guess"
      }, pointValues);
    }

    if (aliveImpostors.length === 0 && aliveMrWhite.length === 0) {
      return this.#finalizeRound({
        title: "Civilians Win!",
        reason: "All Impostors and WhiteMan have been eliminated.",
        winners: ["civilian"]
      }, pointValues);
    }

    // Custom Max Eliminations limit reached while hidden roles still survive
    if (maxElims > 0 && elimsUsed >= maxElims) {
      if (aliveImpostors.length > 0 && aliveMrWhite.length > 0) {
        return this.#finalizeRound({
          title: "Impostor & WhiteMan Win!",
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
          title: "WhiteMan Wins!",
          reason: `WhiteMan survived all ${maxElims} eliminations!`,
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
          title: "Impostor & WhiteMan Win!",
          reason: `Both an Impostor and WhiteMan ${endgameMsg}`,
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
          title: "WhiteMan Wins!",
          reason: `WhiteMan ${endgameMsg}`,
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
    if (!this.#state.stats) this.#state.stats = {};

    for (const p of this.#state.players) {
      let delta = 0;
      let won = false;
      if (p.role === "civilian" && outcome.winners.includes("civilian")) {
        delta = Number(pts.civilianWin) || 0;
        won = true;
      } else if (p.role === "impostor" && outcome.winners.includes("impostor")) {
        delta = Number(pts.impostorWin) || 0;
        won = true;
      } else if (p.role === "mrwhite" && outcome.winners.includes("mrwhite")) {
        delta = outcome.mrWhiteWinType === "guess"
          ? (Number(pts.mrWhiteGuess) || 0)
          : (Number(pts.mrWhiteSurvive) || 0);
        won = true;
      }
      earned[p.name] = delta;

      if (!this.#state.roundScored) {
        this.#state.scores[p.name] = (this.#state.scores[p.name] || 0) + delta;
        const st = this.#state.stats[p.name] || {
          civWins: 0, impWins: 0, mwWins: 0, mwGuesses: 0, rounds: 0, streak: 0, bestStreak: 0
        };
        st.rounds += 1;
        if (won) {
          st.streak += 1;
          if (st.streak > st.bestStreak) st.bestStreak = st.streak;
          if (p.role === "civilian") st.civWins += 1;
          if (p.role === "impostor") st.impWins += 1;
          if (p.role === "mrwhite") {
            st.mwWins += 1;
            if (outcome.mrWhiteWinType === "guess") st.mwGuesses += 1;
          }
        } else {
          st.streak = 0;
        }
        this.#state.stats[p.name] = st;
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
