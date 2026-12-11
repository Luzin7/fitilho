export interface ActivityQueue {
  promise: Promise<void> | null;
  again: boolean;
  task?: () => Promise<void>;
}

export function drainActivity(queue: ActivityQueue, task: () => Promise<void>): Promise<void> {
  queue.task = task;
  if (queue.promise) {
    queue.again = true;
    return queue.promise;
  }
  queue.promise = Promise.resolve().then(async () => {
    try {
      do {
        queue.again = false;
        await queue.task?.();
      } while (queue.again);
    } finally {
      queue.promise = null;
    }
  });
  return queue.promise;
}
