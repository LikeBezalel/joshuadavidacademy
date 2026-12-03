import * as Sentry from "@sentry/nextjs";

/**
 * For errors we catch and turn into a friendly response (webhooks, crons,
 * admin actions), which Next.js's onRequestError never sees. `context` must be
 * ids and types only: no emails, names or student writing.
 */
export function reportError(where: string, error: unknown, context?: Record<string, string | number | boolean | null | undefined>) {
  console.error(`[${where}]`, ...(context ? [context] : []), error);
  Sentry.captureException(error instanceof Error ? error : new Error(`${where}: ${String(error)}`), { tags: { where }, extra: context });
}
