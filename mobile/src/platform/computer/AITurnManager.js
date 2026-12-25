/** Lets a computer think, and then act once: however often the table is drawn, a turn is played one time. */
export class AITurnManager {
  #timer = null;

  #key = null;

  /** Whose turn is being thought about, or null. */
  who = null;

  plan({ key, who, ms, act }) {
    if (this.#key === key) return;
    this.stop();
    this.#key = key;
    this.who = who;
    this.#timer = setTimeout(() => {
      this.#timer = null;
      this.who = null;
      act();
    }, ms);
  }

  stop() {
    clearTimeout(this.#timer);
    this.#timer = null;
    this.#key = null;
    this.who = null;
  }
}
