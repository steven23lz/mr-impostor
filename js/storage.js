/* ==========================================================================
   StorageService — Safe localStorage Persistence Wrapper
   ========================================================================== */

export class StorageService {
  static KEYS = Object.freeze({
    THEME: "mr_impostor_theme",
    SETTINGS: "mr_impostor_settings_v1",
    SETUP: "mr_impostor_setup_v1",
    PRESETS: "mr_impostor_presets_v1",
    CUSTOM_WORDS: "mr_impostor_custom_words_v1",
    USED_PAIRS: "mr_impostor_used_pairs_v1",
    GAME: "mr_impostor_game_v1"
  });

  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignore quota / private browsing errors gracefully
    }
  }

  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {}
  }

  getJSON(key, fallback) {
    const raw = this.get(key);
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw);
      return parsed !== null && typeof parsed === "object" ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  setJSON(key, data) {
    this.set(key, JSON.stringify(data));
  }

  clearAll() {
    Object.values(StorageService.KEYS).forEach((k) => this.remove(k));
  }
}
