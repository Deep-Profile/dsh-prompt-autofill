/**
 * Host-only storage for prompt-autofill preferences and templates.
 *
 * The browser never receives filesystem access. The Host half reads and
 * writes one JSON document under $DSH_HOME/data/prompt-autofill/state.json
 * and exposes it through the authenticated route created by index.js.
 */

import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { defaultState, normalizeState, SCHEMA_VERSION } from './state.mjs';

export { SCHEMA_VERSION };
export const MAX_BODY_BYTES = 1024 * 1024;

function expandHome(value) {
  if (value === '~') return homedir();
  if (value.startsWith('~/') || value.startsWith('~\\')) {
    return join(homedir(), value.slice(2));
  }
  return value;
}

/**
 * Resolve the plugin's local data directory, following the DSH data category.
 * @param env - environment variables, defaulting to process.env.
 * @returns absolute directory path.
 */
export function resolveDataDir(env = process.env) {
  const configured = typeof env.DSH_HOME === 'string' ? env.DSH_HOME.trim() : '';
  const root = configured ? expandHome(configured) : join(homedir(), '.dsh');
  return resolve(root, 'data', 'prompt-autofill');
}

export function stateFilePath(dataDir) {
  return join(dataDir, 'state.json');
}

async function quarantineFile(file) {
  const backup = `${file}.corrupt-${Date.now()}.json`;
  await rename(file, backup);
  console.warn(`[prompt-autofill] state file was unreadable; moved it to ${backup}`);
}

export async function readStateFile(file) {
  let rawText;
  try {
    rawText = await readFile(file, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      const fallback = defaultState();
      try {
        await writeStateFile(file, fallback);
      } catch (writeError) {
        console.warn('[prompt-autofill] could not persist default state:', writeError);
      }
      return fallback;
    }
    throw error;
  }
  let raw;
  try {
    raw = JSON.parse(rawText);
  } catch (error) {
    if (error instanceof SyntaxError) {
      await quarantineFile(file);
      return defaultState();
    }
    throw error;
  }
  const normalized = normalizeState(raw);
  const rawVersion = raw && typeof raw === 'object' && Number.isFinite(raw.schemaVersion)
    ? raw.schemaVersion
    : 1;
  if (rawVersion < SCHEMA_VERSION) {
    try {
      await writeStateFile(file, normalized);
    } catch (error) {
      console.warn('[prompt-autofill] could not persist state migration:', error);
    }
  }
  return normalized;
}

export async function writeStateFile(file, state) {
  const normalized = normalizeState(state);
  await mkdir(dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  const body = `${JSON.stringify(normalized, null, 2)}\n`;
  try {
    await writeFile(temp, body, { encoding: 'utf8', mode: 0o600 });
    await rename(temp, file);
  } catch (error) {
    await rm(temp, { force: true }).catch(() => {});
    throw error;
  }
  return normalized;
}

function readBody(req) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', (chunk) => {
      if (tooLarge) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        chunks.length = 0;
        const error = new Error('request body too large');
        error.code = 'BODY_TOO_LARGE';
        reject(error);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) return;
      resolveBody(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, value, extraHeaders = {}) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
    ...extraHeaders,
  });
  res.end(body);
}

function serializeLock() {
  let chain = Promise.resolve();
  return (task) => {
    const run = chain.then(task, task);
    chain = run.then(() => undefined, () => undefined);
    return run;
  };
}

/**
 * Build the Node request handler served at /prompt-autofill/state.
 * GET returns the normalized state; POST accepts { baseRevision, state } and
 * replaces the document when baseRevision still matches the stored revision.
 * @param options - optional data directory override for tests.
 * @returns async HTTP handler.
 */
export function createStateHandler(options = {}) {
  const dataDir = options.dataDir ? resolve(options.dataDir) : resolveDataDir();
  const file = stateFilePath(dataDir);
  const locked = serializeLock();

  return async function handler(req, res) {
    try {
      if (req.method === 'GET') {
        const state = await locked(() => readStateFile(file));
        sendJson(res, 200, state);
        return;
      }
      if (req.method === 'POST') {
        let rawBody;
        try {
          rawBody = await readBody(req);
        } catch (error) {
          if (error && error.code === 'BODY_TOO_LARGE') {
            sendJson(res, 413, { error: 'request_too_large' });
            return;
          }
          throw error;
        }
        let payload;
        try {
          payload = JSON.parse(rawBody || '{}');
        } catch {
          sendJson(res, 400, { error: 'invalid_json' });
          return;
        }
        if (
          !payload
          || typeof payload !== 'object'
          || !Number.isSafeInteger(payload.baseRevision)
          || payload.baseRevision < 0
          || !payload.state
          || typeof payload.state !== 'object'
        ) {
          sendJson(res, 400, { error: 'invalid_request' });
          return;
        }
        let result;
        try {
          result = await locked(async () => {
            const current = await readStateFile(file);
            if (payload.baseRevision !== current.revision) {
              return { conflict: true, state: current };
            }
            const next = normalizeState({
              ...payload.state,
              revision: current.revision + 1,
            });
            const saved = await writeStateFile(file, next);
            return { conflict: false, state: saved };
          });
        } catch (error) {
          if (error instanceof SyntaxError || (error && error.message === 'unsupported prompt-autofill state schema')) {
            sendJson(res, 400, { error: 'invalid_state' });
            return;
          }
          throw error;
        }
        if (result.conflict) {
          sendJson(res, 409, { error: 'revision_conflict', state: result.state });
          return;
        }
        sendJson(res, 200, result.state);
        return;
      }
      sendJson(
        res,
        405,
        { error: 'method_not_allowed' },
        { allow: 'GET, POST' },
      );
    } catch (error) {
      console.error('[prompt-autofill] state route failed:', error);
      if (!res.headersSent) {
        sendJson(res, 500, { error: 'storage_error' });
      } else {
        res.end();
      }
    }
  };
}
