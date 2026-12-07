/* ==========================================================================
   OverlayController — Native <dialog> Modals, Toasts & Back-Button Guard
   ========================================================================== */

export class OverlayController {
  #confirmDialog;
  #confirmTitle;
  #confirmMessage;
  #confirmOk;
  #confirmResolver = null;
  #toastEl;
  #toastTimer = null;
  #backGuardActive = false;

  constructor(onBackDuringGame) {
    this.#confirmDialog = document.getElementById("dialog-confirm");
    this.#confirmTitle = document.getElementById("confirm-title");
    this.#confirmMessage = document.getElementById("confirm-message");
    this.#confirmOk = document.getElementById("btn-confirm-ok");
    this.#toastEl = document.getElementById("toast");

    this.#confirmDialog.addEventListener("close", () => {
      const val = this.#confirmDialog.returnValue;
      this.#confirmDialog.returnValue = "";
      if (this.#confirmResolver) {
        const resolve = this.#confirmResolver;
        this.#confirmResolver = null;
        resolve(val === "confirm");
      }
    });

    window.addEventListener("popstate", () => {
      if (!this.#backGuardActive) return;
      try {
        history.pushState({ mrImpostorGuard: true }, "");
      } catch {}
      onBackDuringGame();
    });
  }

  confirm(title, message, okLabel = "Confirm", isDanger = true) {
    return new Promise((resolve) => {
      this.#confirmResolver = resolve;
      this.#confirmTitle.textContent = title;
      this.#confirmMessage.textContent = message;
      this.#confirmOk.textContent = okLabel;
      this.#confirmOk.classList.toggle("btn--danger", isDanger);
      this.#confirmOk.classList.toggle("btn--primary", !isDanger);
      this.#confirmDialog.returnValue = "";
      this.#confirmDialog.showModal();
    });
  }

  showToast(message, durationMs = 2600) {
    this.#toastEl.textContent = message;
    this.#toastEl.hidden = false;
    clearTimeout(this.#toastTimer);
    this.#toastTimer = setTimeout(() => {
      this.#toastEl.hidden = true;
    }, durationMs);
  }

  hideToast() {
    clearTimeout(this.#toastTimer);
    this.#toastEl.hidden = true;
  }

  setBackGuard(enabled) {
    if (enabled && !this.#backGuardActive) {
      this.#backGuardActive = true;
      try {
        history.pushState({ mrImpostorGuard: true }, "");
      } catch {}
    } else if (!enabled) {
      this.#backGuardActive = false;
    }
  }
}
