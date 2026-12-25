/**
 * Runs one check at a time. Anyone who asks while it is running gets the answer to that one. A check with no answer
 * after `ms` fails, so the next one starts fresh instead of joining one that is stuck.
 */
export function createSharedCheck<T>(ms: number) {
  let running: Promise<T> | undefined;

  return (run: () => Promise<T>): Promise<T> => {
    if (running) return running;
    let timer: ReturnType<typeof setTimeout>;
    const tooLong = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('No answer in time')), ms);
    });
    running = Promise.race([run(), tooLong]).finally(() => {
      clearTimeout(timer);
      running = undefined;
    });
    return running;
  };
}
