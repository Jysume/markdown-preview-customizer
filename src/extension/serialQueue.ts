/**
 * Serializes asynchronous tasks in FIFO order without letting one failure
 * block subsequent queued tasks.
 */
export class SerialTaskQueue {
  private tail: Promise<void> = Promise.resolve();
  private pendingCount = 0;

  public get pending(): number {
    return this.pendingCount;
  }

  public enqueue<T>(task: () => Promise<T>): Promise<T> {
    this.pendingCount++;
    const run = async (): Promise<T> => {
      try {
        return await task();
      } finally {
        this.pendingCount = Math.max(0, this.pendingCount - 1);
      }
    };
    const next = this.tail.then(run, run);
    this.tail = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }
}
