/** A mistake the player can fix. Its message is written for them and is safe to show. */
export class PlayError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.expose = true;
    this.status = status;
  }
}
