import { after } from "next/server";

/**
 * Runs work the caller does not need to wait for, once the response is sent.
 * The platform keeps the server alive until it finishes. Never use it for a
 * check that decides the response.
 */
export function runAfterResponse(label: string, task: () => Promise<unknown>): void {
  after(async () => {
    try {
      await task();
    } catch (error) {
      console.error(`${label} failed after the response was sent:`, error);
    }
  });
}
