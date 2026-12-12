/* ==========================================================================
   PresetManager — Saved Player Group Rosters (Barkada, Family, Office, etc.)
   ========================================================================== */

import { StorageService } from "./storage.js";
import { MAX_PLAYERS, cleanLabel } from "./utils.js";

export class PresetManager {
  #storage;
  #presets = [];

  constructor(storage) {
    this.#storage = storage;
    this.reload();
  }

  get all() {
    return this.#presets;
  }

  reload() {
    const saved = this.#storage.getJSON(StorageService.KEYS.PRESETS, []);
    this.#presets = Array.isArray(saved)
      ? saved.filter((p) => p && p.name && Array.isArray(p.players))
      : [];
  }

  #persist() {
    this.#storage.setJSON(StorageService.KEYS.PRESETS, this.#presets);
  }

  save(rawName, players) {
    const name = cleanLabel(rawName);
    if (!name || !Array.isArray(players) || players.length === 0) return null;

    const cleanPlayers = players.slice(0, MAX_PLAYERS);
    const existing = this.#presets.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      existing.name = name;
      existing.players = cleanPlayers;
    } else {
      this.#presets.unshift({
        id: `grp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        players: cleanPlayers
      });
    }
    this.#persist();
    return name;
  }

  getById(id) {
    return this.#presets.find((p) => p.id === id) || null;
  }

  remove(id) {
    this.#presets = this.#presets.filter((p) => p.id !== id);
    this.#persist();
  }
}
