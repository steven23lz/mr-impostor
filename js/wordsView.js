/* ==========================================================================
   WordsView — Word Packs Stats, No-Repeat History & Custom Words CRUD/JSON
   ========================================================================== */

import { WORD_CATEGORIES } from "../words.js";
import { CUSTOM_CATEGORY, cleanLabel, normalizeText } from "./utils.js";

export class WordsView {
  #ctx;
  #dom = {};
  #lastVersion = -1;

  constructor(ctx) {
    this.#ctx = ctx;
    this.#cacheDOM();
    this.#bindEvents();
  }

  #cacheDOM() {
    const ids = [
      "words-builtin-total", "words-used-summary", "words-pack-grid", "btn-reset-used-words",
      "words-custom-count", "form-custom-word", "custom-word-id", "input-custom-civ",
      "input-custom-imp", "select-custom-cat", "select-custom-diff", "custom-word-error",
      "btn-save-custom", "btn-cancel-edit", "btn-open-io", "custom-words-list",
      "custom-words-empty", "dialog-word-io", "textarea-word-io", "io-error",
      "btn-io-copy", "btn-io-import", "btn-io-close"
    ];
    for (const id of ids) this.#dom[id] = document.getElementById(id);
  }

  invalidateCache() {
    this.#lastVersion = -1;
  }

  #bindEvents() {
    const d = this.#dom;
    const { sound, wordBank, overlay } = this.#ctx;

    d["btn-reset-used-words"].addEventListener("click", async () => {
      const ok = await overlay.confirm(
        "Reset played word history?",
        "This marks all previously played words as fresh again so they can appear in future games.",
        "Reset History",
        true
      );
      if (!ok) return;
      wordBank.resetUsedHistory();
      sound.play("hide");
      overlay.showToast("Played word history cleared.");
      this.render();
    });

    d["btn-cancel-edit"].addEventListener("click", () => {
      sound.play("tap");
      this.#resetForm();
    });

    d["form-custom-word"].addEventListener("submit", (e) => {
      e.preventDefault();
      const err = d["custom-word-error"];
      const editId = d["custom-word-id"].value;
      const civilian = cleanLabel(d["input-custom-civ"].value);
      const impostor = cleanLabel(d["input-custom-imp"].value);
      const category = d["select-custom-cat"].value || CUSTOM_CATEGORY;
      const difficulty = d["select-custom-diff"].value || "medium";

      if (!civilian || !impostor) {
        err.textContent = "Enter both a Civilian word and an Impostor word.";
        err.hidden = false;
        sound.play("error");
        return;
      }
      if (normalizeText(civilian) === normalizeText(impostor)) {
        err.textContent = "The two words must be different.";
        err.hidden = false;
        sound.play("error");
        return;
      }
      if (wordBank.hasDuplicate(civilian, impostor, editId || null)) {
        err.textContent = "This word pair already exists.";
        err.hidden = false;
        sound.play("error");
        return;
      }

      err.hidden = true;
      wordBank.saveCustomWord({ id: editId || null, civilian, impostor, category, difficulty });
      if (!editId && category === CUSTOM_CATEGORY && !this.#ctx.setup.categories.includes(CUSTOM_CATEGORY)) {
        this.#ctx.setup.categories.push(CUSTOM_CATEGORY);
        this.#ctx.saveSetup();
      }

      sound.play("add");
      overlay.showToast(editId ? "Custom pair updated!" : "Custom pair added!");
      this.#resetForm();
      this.render();
    });

    d["custom-words-list"].addEventListener("click", async (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const item = wordBank.customWords.find((w) => w.id === btn.dataset.id);
      if (!item) return;

      if (btn.dataset.action === "edit") {
        sound.play("tap");
        d["custom-word-id"].value = item.id;
        d["input-custom-civ"].value = item.civilian;
        d["input-custom-imp"].value = item.impostor;
        d["select-custom-cat"].value = item.category;
        d["select-custom-diff"].value = item.difficulty || "medium";
        d["btn-save-custom"].textContent = "Save Changes";
        d["btn-cancel-edit"].hidden = false;
        d["custom-word-error"].hidden = true;
        d["input-custom-civ"].focus();
      } else if (btn.dataset.action === "delete") {
        const ok = await overlay.confirm(
          "Delete word pair?",
          `Remove "${item.civilian} / ${item.impostor}" from My Words?`,
          "Delete",
          true
        );
        if (ok) {
          wordBank.deleteCustomWord(item.id);
          if (d["custom-word-id"].value === item.id) this.#resetForm();
          sound.play("hide");
          overlay.showToast("Custom pair deleted.");
          this.render();
        }
      }
    });

    d["btn-open-io"].addEventListener("click", () => {
      sound.play("tap");
      d["textarea-word-io"].value = wordBank.exportCustomJSON();
      d["io-error"].hidden = true;
      d["dialog-word-io"].showModal();
    });

    d["btn-io-close"].addEventListener("click", () => {
      sound.play("tap");
      d["dialog-word-io"].close();
    });

    d["btn-io-copy"].addEventListener("click", async () => {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(d["textarea-word-io"].value);
        } else {
          d["textarea-word-io"].select();
          document.execCommand("copy");
        }
        sound.play("add");
        overlay.showToast("Custom words JSON copied!");
      } catch {
        overlay.showToast("Select the text and copy manually.");
      }
    });

    d["btn-io-import"].addEventListener("click", () => {
      const raw = d["textarea-word-io"].value.trim();
      if (!raw) {
        d["io-error"].textContent = "Paste a JSON array of word pairs first.";
        d["io-error"].hidden = false;
        sound.play("error");
        return;
      }
      const res = wordBank.importCustomJSON(raw);
      if (res.error) {
        d["io-error"].textContent = res.error;
        d["io-error"].hidden = false;
        sound.play("error");
        return;
      }
      if (res.addedCustomCategory && !this.#ctx.setup.categories.includes(CUSTOM_CATEGORY)) {
        this.#ctx.setup.categories.push(CUSTOM_CATEGORY);
        this.#ctx.saveSetup();
      }
      d["io-error"].hidden = true;
      d["dialog-word-io"].close();
      sound.play("add");
      overlay.showToast(
        `Imported ${res.added} pair${res.added === 1 ? "" : "s"}${res.skipped ? ` (${res.skipped} skipped)` : ""}.`
      );
      this.render();
    });
  }

  render() {
    const d = this.#dom;
    const wordBank = this.#ctx.wordBank;
    if (this.#lastVersion === wordBank.version) return;
    this.#lastVersion = wordBank.version;

    d["words-builtin-total"].textContent = `${wordBank.builtinCount} built-in`;
    const played = wordBank.getTotalPlayedStats();
    d["words-used-summary"].textContent = `${played.remaining} of ${played.total} pairs unplayed (${played.used} played — never repeats automatically).`;
    d["btn-reset-used-words"].hidden = played.used === 0;

    const packFrag = document.createDocumentFragment();
    for (const cat of WORD_CATEGORIES) {
      const left = wordBank.getCategoryRemaining(cat, "mixed");
      const total = wordBank.getCategoryCount(cat, "mixed");
      const div = document.createElement("div");
      div.className = "pack-stat";
      const n = document.createElement("span");
      n.className = "pack-stat-name";
      n.textContent = cat;
      const c = document.createElement("span");
      c.className = "pack-stat-count";
      c.textContent = `${left}/${total}`;
      div.append(n, c);
      packFrag.appendChild(div);
    }
    d["words-pack-grid"].replaceChildren(packFrag);

    const select = d["select-custom-cat"];
    if (select.options.length === 0) {
      const optFrag = document.createDocumentFragment();
      [CUSTOM_CATEGORY].concat(WORD_CATEGORIES).forEach((cat) => {
        const opt = document.createElement("option");
        opt.value = cat;
        opt.textContent = cat;
        optFrag.appendChild(opt);
      });
      select.appendChild(optFrag);
    }

    const customList = wordBank.customWords;
    d["words-custom-count"].textContent = `${customList.length} custom`;

    if (customList.length === 0) {
      d["custom-words-list"].replaceChildren();
      d["custom-words-empty"].hidden = false;
      return;
    }

    d["custom-words-empty"].hidden = true;
    const listFrag = document.createDocumentFragment();
    for (const item of customList) {
      const li = document.createElement("li");
      li.className = "custom-word-item";
      const info = document.createElement("div");
      info.className = "custom-word-info";
      const pairEl = document.createElement("span");
      pairEl.className = "custom-word-pair";
      pairEl.textContent = `${item.civilian} / ${item.impostor}`;
      const metaEl = document.createElement("span");
      metaEl.className = "custom-word-meta";
      metaEl.textContent = `${item.category} · ${item.difficulty}`;
      info.append(pairEl, metaEl);

      const btns = document.createElement("div");
      btns.className = "custom-word-btns";
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "mini-btn";
      editBtn.dataset.action = "edit";
      editBtn.dataset.id = item.id;
      editBtn.textContent = "Edit";
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "mini-btn mini-btn--danger";
      delBtn.dataset.action = "delete";
      delBtn.dataset.id = item.id;
      delBtn.textContent = "Delete";
      btns.append(editBtn, delBtn);

      li.append(info, btns);
      listFrag.appendChild(li);
    }
    d["custom-words-list"].replaceChildren(listFrag);
  }

  #resetForm() {
    const d = this.#dom;
    d["custom-word-id"].value = "";
    d["input-custom-civ"].value = "";
    d["input-custom-imp"].value = "";
    d["select-custom-diff"].value = "medium";
    d["btn-save-custom"].textContent = "Add Pair";
    d["btn-cancel-edit"].hidden = true;
    d["custom-word-error"].hidden = true;
  }
}
