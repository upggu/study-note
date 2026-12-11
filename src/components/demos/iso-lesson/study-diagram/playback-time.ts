// Only time spent playing contributes to the current transfer.
export class PlaybackTime {
  private startedAt: number | null = null;
  private offset = 0;

  start(now: number) {
    this.offset = 0;
    this.startedAt = now;
  }

  elapsed(now: number) {
    return this.offset + (this.startedAt === null ? 0 : now - this.startedAt);
  }

  pause(now: number) {
    this.offset = this.elapsed(now);
    this.startedAt = null;
  }

  resume(now: number) {
    this.startedAt = now;
  }
}
