/* ==========================================================================
   WordBankManager — Indexed Word Pool & Permanent No-Repeat Tracking
   Once a word pair is played, it will NEVER repeat automatically.
   ========================================================================== */

import { WORD_CATEGORIES, WORD_BANK } from "../words.js";
import { StorageService } from "./storage.js";
import { CUSTOM_CATEGORY, cleanLabel, normalizeText, pairKey } from "./utils.js";

export class WordBankManager {
  #storage;
  #builtinPairs;
  #customWords = [];
  #usedSet = new Set();
  #allKeysSet = new Set();
  #categoryIndex = new Map();
  #version = 0;

  constructor(storage) {
    this.#storage = storage;
    this.#builtinPairs = WORD_BANK.map((p) => ({ ...p, _key: pairKey(p) }));
    this.reload();
  }

  get version() {
    return this.#version;
  }

  get builtinCount() {
    return this.#builtinPairs.length;
  }

  get customWords() {
    return this.#customWords;
  }

  reload() {
    const savedCustom = this.#storage.getJSON(StorageService.KEYS.CUSTOM_WORDS, []);
    this.#customWords = Array.isArray(savedCustom)
      ? savedCustom.map((w) => ({ ...w, _key: pairKey(w) }))
      : [];
    const savedUsed = this.#storage.getJSON(StorageService.KEYS.USED_PAIRS, []);
    this.#usedSet = new Set(Array.isArray(savedUsed) ? savedUsed : []);
    this.#rebuildIndex();
  }

  #rebuildIndex() {
    this.#categoryIndex.clear();
    this.#allKeysSet.clear();
    const all = this.#builtinPairs.concat(this.#customWords);

    for (let i = 0; i < all.length; i++) {
      const p = all[i];
      this.#allKeysSet.add(p._key);
      let bucket = this.#categoryIndex.get(p.category);
      if (!bucket) {
        bucket = { all: [], easy: [], medium: [], hard: [] };
        this.#categoryIndex.set(p.category, bucket);
      }
      bucket.all.push(p);
      if (bucket[p.difficulty]) bucket[p.difficulty].push(p);
    }
    this.#version++;
  }

  #saveCustom() {
    const clean = this.#customWords.map(({ id, civilian, impostor, category, difficulty }) => ({
      id,
      civilian,
      impostor,
      category,
      difficulty
    }));
    this.#storage.setJSON(StorageService.KEYS.CUSTOM_WORDS, clean);
    this.#rebuildIndex();
  }

  #saveUsed() {
    this.#storage.setJSON(StorageService.KEYS.USED_PAIRS, Array.from(this.#usedSet));
    this.#version++;
  }

  resetUsedHistory() {
    this.#usedSet.clear();
    this.#saveUsed();
  }

  getAvailableCategories() {
    const cats = WORD_CATEGORIES.slice();
    if (this.#categoryIndex.has(CUSTOM_CATEGORY)) cats.push(CUSTOM_CATEGORY);
    return cats;
  }

  getCategoryCount(category, difficulty = "mixed") {
    const bucket = this.#categoryIndex.get(category);
    if (!bucket) return 0;
    return difficulty === "mixed" ? bucket.all.length : (bucket[difficulty]?.length || 0);
  }

  getCategoryRemaining(category, difficulty = "mixed") {
    const bucket = this.#categoryIndex.get(category);
    if (!bucket) return 0;
    const list = difficulty === "mixed" ? bucket.all : (bucket[difficulty] || []);
    let left = 0;
    for (let i = 0; i < list.length; i++) {
      if (!this.#usedSet.has(list[i]._key)) left++;
    }
    return left;
  }

  getFilteredPool(categories, difficulty) {
    const out = [];
    for (let i = 0; i < categories.length; i++) {
      const bucket = this.#categoryIndex.get(categories[i]);
      if (!bucket) continue;
      const list = difficulty === "mixed" ? bucket.all : (bucket[difficulty] || []);
      for (let j = 0; j < list.length; j++) out.push(list[j]);
    }
    return out;
  }

  getPoolStats(categories, difficulty) {
    const pool = this.getFilteredPool(categories, difficulty);
    let remaining = 0;
    for (let i = 0; i < pool.length; i++) {
      if (!this.#usedSet.has(pool[i]._key)) remaining++;
    }
    return { total: pool.length, remaining };
  }

  getTotalPlayedStats() {
    const total = this.#builtinPairs.length + this.#customWords.length;
    let used = 0;
    this.#allKeysSet.forEach((k) => {
      if (this.#usedSet.has(k)) used++;
    });
    return { used, remaining: total - used, total };
  }

  // Strictly non-repeating: returns null if every pair in the filter has already been played
  pickNextPair(categories, difficulty) {
    const pool = this.getFilteredPool(categories, difficulty);
    const unused = pool.filter((p) => !this.#usedSet.has(p._key));
    if (unused.length === 0) return null;

    const chosen = unused[Math.floor(Math.random() * unused.length)];
    this.#usedSet.add(chosen._key);
    this.#saveUsed();

    const swap = Math.random() < 0.5;
    return {
      civilianWord: swap ? chosen.impostor : chosen.civilian,
      impostorWord: swap ? chosen.civilian : chosen.impostor,
      category: chosen.category,
      difficulty: chosen.difficulty
    };
  }

  hasDuplicate(civilian, impostor, ignoreId = null) {
    const key = pairKey({ civilian, impostor });
    if (!this.#allKeysSet.has(key)) return false;
    if (!ignoreId) return true;
    const existing = this.#customWords.find((w) => w.id === ignoreId);
    return !(existing && existing._key === key);
  }

  saveCustomWord({ id, civilian, impostor, category, difficulty }) {
    const key = pairKey({ civilian, impostor });
    if (id) {
      const item = this.#customWords.find((w) => w.id === id);
      if (item) {
        item.civilian = civilian;
        item.impostor = impostor;
        item.category = category;
        item.difficulty = difficulty;
        item._key = key;
      }
    } else {
      this.#customWords.unshift({
        id: `cw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        civilian,
        impostor,
        category,
        difficulty,
        _key: key
      });
    }
    this.#saveCustom();
  }

  deleteCustomWord(id) {
    this.#customWords = this.#customWords.filter((w) => w.id !== id);
    this.#saveCustom();
  }

  exportCustomJSON() {
    return JSON.stringify(
      this.#customWords.map(({ civilian, impostor, category, difficulty }) => ({
        civilian,
        impostor,
        category,
        difficulty
      })),
      null,
      2
    );
  }

  importCustomJSON(rawText) {
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return { error: "Invalid JSON format. Check brackets and quotes." };
    }
    if (!Array.isArray(parsed)) {
      return { error: "JSON must be an array of { civilian, impostor, category } objects." };
    }

    const validCats = new Set([CUSTOM_CATEGORY].concat(WORD_CATEGORIES));
    let added = 0;
    let skipped = 0;
    let addedCustomCategory = false;

    parsed.forEach((item, idx) => {
      if (!item || typeof item !== "object") {
        skipped++;
        return;
      }
      const civilian = cleanLabel(item.civilian);
      const impostor = cleanLabel(item.impostor);
      if (!civilian || !impostor || normalizeText(civilian) === normalizeText(impostor)) {
        skipped++;
        return;
      }
      const key = pairKey({ civilian, impostor });
      if (this.#allKeysSet.has(key)) {
        skipped++;
        return;
      }
      const category = validCats.has(item.category) ? item.category : CUSTOM_CATEGORY;
      const difficulty = ["easy", "medium", "hard"].includes(item.difficulty) ? item.difficulty : "medium";

      this.#allKeysSet.add(key);
      this.#customWords.unshift({
        id: `cw_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
        civilian,
        impostor,
        category,
        difficulty,
        _key: key
      });
      if (category === CUSTOM_CATEGORY) addedCustomCategory = true;
      added++;
    });

    if (added === 0 && skipped > 0) {
      return { error: `No new valid pairs imported (${skipped} skipped or duplicates).` };
    }

    this.#saveCustom();
    return { added, skipped, addedCustomCategory };
  }
}
