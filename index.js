/**
 * Host half of the prompt autofill bundle.
 *
 * The browser manages the candidate bar and the composer draft; this half owns
 * the local state file under the DSH data directory and exposes it through an
 * authenticated, same-origin route.
 */

import { createStateHandler, resolveDataDir } from './src/storage.mjs';

export const inject = ['webServer'];

export function apply(ctx) {
  const handler = createStateHandler({ dataDir: resolveDataDir() });
  ctx.effect(() =>
    ctx.webServer.register({
      kind: 'exact',
      path: '/prompt-autofill/state',
      auth: 'required',
      handler,
    }),
  );
}
