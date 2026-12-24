const DEFAULT_SHUTDOWN_ACTION_TIMEOUT_MS = 2_000;

export async function runShutdownActions(
  actions: readonly (() => Promise<unknown>)[],
  onError: (error: unknown) => void,
  timeoutMs = DEFAULT_SHUTDOWN_ACTION_TIMEOUT_MS,
): Promise<void> {
  for (const action of actions) {
    let timeout: ReturnType<typeof setTimeout> | undefined;

    try {
      await Promise.race([
        action(),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error('Shutdown action timed out')),
            timeoutMs,
          );
        }),
      ]);
    } catch (error) {
      onError(error);
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }
}
