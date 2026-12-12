import { describe, expect, test } from 'bun:test';
import { SerialTaskQueue } from '../src/extension/serialQueue';

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('SerialTaskQueue', () => {
  test('executes concurrent tasks strictly sequentially in FIFO order', async () => {
    const queue = new SerialTaskQueue();
    const events: string[] = [];
    let active = 0;
    let maxActive = 0;

    const p1 = queue.enqueue(async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      events.push('start:1');
      await delay(20);
      events.push('end:1');
      active--;
      return 1;
    });

    const p2 = queue.enqueue(async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      events.push('start:2');
      await delay(5);
      events.push('end:2');
      active--;
      return 2;
    });

    const p3 = queue.enqueue(async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      events.push('start:3');
      events.push('end:3');
      active--;
      return 3;
    });

    expect(queue.pending).toBe(3);
    const results = await Promise.all([p1, p2, p3]);
    expect(results).toEqual([1, 2, 3]);
    expect(maxActive).toBe(1);
    expect(events).toEqual([
      'start:1',
      'end:1',
      'start:2',
      'end:2',
      'start:3',
      'end:3',
    ]);
    expect(queue.pending).toBe(0);
  });

  test('isolates async rejections and synchronous throws without blocking subsequent tasks', async () => {
    const queue = new SerialTaskQueue();
    const executed: string[] = [];

    const p1 = queue.enqueue(async () => {
      executed.push('task1');
      await delay(5);
      throw new Error('async failure');
    });

    const p2 = queue.enqueue(() => {
      executed.push('task2');
      throw new Error('sync failure');
    });

    const p3 = queue.enqueue(async () => {
      executed.push('task3');
      return 'ok';
    });

    expect(queue.pending).toBe(3);

    await expect(p1).rejects.toThrow('async failure');
    await expect(p2).rejects.toThrow('sync failure');
    await expect(p3).resolves.toBe('ok');

    expect(executed).toEqual(['task1', 'task2', 'task3']);
    expect(queue.pending).toBe(0);
  });
});
