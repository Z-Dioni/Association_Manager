import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config.js';

const AUTH_LOCK_WAIT_MS = 10_000;

async function authLock(name, acquireTimeout, operation) {
  const lockManager = globalThis.navigator?.locks;
  if (!lockManager) {
    return operation();
  }

  // Queue a refresh tick if another tab briefly owns the session lock.
  const timeout = acquireTimeout === 0 ? AUTH_LOCK_WAIT_MS : acquireTimeout;
  if (timeout < 0) {
    return lockManager.request(name, { mode: 'exclusive' }, operation);
  }

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), timeout);
  try {
    return await lockManager.request(
      name,
      { mode: 'exclusive', signal: controller.signal },
      operation,
    );
  } catch (error) {
    if (controller.signal.aborted) {
      const timeoutError = new Error(`L’acquisition du verrou d’authentification a dépassé ${timeout} ms.`);
      timeoutError.isAcquireTimeout = true;
      throw timeoutError;
    }
    throw error;
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    lock: authLock,
  },
});
