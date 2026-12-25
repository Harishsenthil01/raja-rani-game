/**
 * How much of the internet one voice may use. Every connection has its own: a friend on bad mobile data gets a smaller
 * voice, and the others keep the full one. It goes down quickly, because a broken voice is worse than a plain one, and
 * comes back up slowly.
 */
export const RATES = [32000, 24000, 16000, 10000]; // bits a second. Opus speech is still clear at 16000.
const BAD = { lost: 0.08, delay: 0.7 }; // more than 8 of 100 packets lost, or 0.7 s there and back
const GOOD = { lost: 0.02, delay: 0.4 };
const DOWN = 2; // so many bad reports in a row, about 2 seconds
const UP = 10; // so many good ones

export class Quality {
  /** `best`: the highest step that makes sense, 1 in large rooms. */
  constructor(best = 0) {
    this.best = best;
    this.at = best;
    this.bad = 0;
    this.good = 0;
  }

  get rate() {
    return RATES[this.at];
  }

  /** What the other phone reports about my voice: the share of packets that got lost (0 to 1), and seconds there and back. True if the rate has changed. */
  report({ lost = 0, delay = 0 }) {
    const was = this.at;
    if (lost > BAD.lost || delay > BAD.delay) {
      this.good = 0;
      if (++this.bad >= DOWN && this.at < RATES.length - 1) {
        this.at += 1;
        this.bad = 0;
      }
    } else {
      this.bad = 0;
      if (lost > GOOD.lost || delay > GOOD.delay) this.good = 0;
      else if (++this.good >= UP && this.at > this.best) {
        this.at -= 1;
        this.good = 0;
      }
    }
    return this.at !== was;
  }
}
