/** All the computers of one match: what each has noticed so far, and whose turn it is to think. */
import { decide } from './AIDecisionEngine.js';
import { thinkMs } from './AIDifficultyManager.js';
import { AITurnManager } from './AITurnManager.js';

export class ComputerPlayerManager {
  /**
   * players  everyone at the table; the ones with `computer` are played here
   * memory   what they had noticed when the match was saved
   * pace     how long they think in this game compared with others
   * now      for tests: (ms) => how long to wait really
   */
  constructor({ adapter, players, level, speed, extra, memory, pace = 1, rng = Math.random, wait = (ms) => ms }) {
    this.adapter = adapter;
    this.level = level;
    this.speed = speed;
    this.extra = extra;
    this.pace = pace;
    this.rng = rng;
    this.wait = wait;
    this.ids = players.filter((p) => p.computer).map((p) => p.id);
    this.memory = Object.fromEntries(this.ids.map((id) => [id, memory?.[id] ?? adapter.memory()]));
    this.turns = new AITurnManager();
  }

  has(id) {
    return this.ids.includes(id);
  }

  get thinking() {
    return this.turns.who;
  }

  /** Something changed. Every computer looks at the table from its own seat: `viewOf(id)` is all it gets. */
  watch(viewOf) {
    for (const id of this.ids) this.adapter.observe(this.memory[id], viewOf(id), id);
  }

  /** The move a computer makes now. */
  decide(id, viewOf) {
    return decide(this.adapter, { view: viewOf(id), me: id, memory: this.memory[id], level: this.level, extra: this.extra, rng: this.rng });
  }

  /** It is this computer's turn: it thinks for a while and then plays. `hurry`: the player is only watching. `least`: not before so many ms. */
  turn({ id, key, viewOf, act, hurry = false, least = 0 }) {
    const ms = this.wait(Math.max(least, thinkMs({ level: this.level, speed: this.speed, pace: this.pace * (hurry ? 0.4 : 1), rng: this.rng })));
    this.turns.plan({ key, who: id, ms, act: () => act(this.decide(id, viewOf)) });
  }

  stop() {
    this.turns.stop();
  }
}
