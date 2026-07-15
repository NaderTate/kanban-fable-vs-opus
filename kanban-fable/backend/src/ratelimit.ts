/**
 * In-memory fixed-window rate limiters (R15). Enforced server-side so limits
 * hold against direct API calls, not just the UI.
 *
 * Thresholds (documented in README):
 *  - Failed logins: 8 per 15 min, keyed by account (email) AND by IP.
 *  - Invitation sends: 20 per hour, keyed by member (user id).
 */
interface Bucket {
  count: number;
  resetAt: number;
}

class RateLimiter {
  private buckets = new Map<string, Bucket>();
  constructor(
    private limit: number,
    private windowMs: number,
  ) {}

  /** Returns true if the action is allowed (and counts it), false if limited. */
  hit(key: string, now: number): boolean {
    const b = this.buckets.get(key);
    if (!b || now >= b.resetAt) {
      this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
      return true;
    }
    if (b.count >= this.limit) return false;
    b.count++;
    return true;
  }

  /** Peek without counting — used to block before verifying credentials. */
  isBlocked(key: string, now: number): boolean {
    const b = this.buckets.get(key);
    if (!b || now >= b.resetAt) return false;
    return b.count >= this.limit;
  }

  clear(key: string): void {
    this.buckets.delete(key);
  }

  sweep(now: number): void {
    for (const [k, b] of this.buckets) if (now >= b.resetAt) this.buckets.delete(k);
  }
}

export const LOGIN_LIMIT = 8;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const INVITE_LIMIT = 20;
export const INVITE_WINDOW_MS = 60 * 60 * 1000;

export const loginLimiter = new RateLimiter(LOGIN_LIMIT, LOGIN_WINDOW_MS);
export const inviteLimiter = new RateLimiter(INVITE_LIMIT, INVITE_WINDOW_MS);

setInterval(() => {
  const now = Date.now();
  loginLimiter.sweep(now);
  inviteLimiter.sweep(now);
}, 5 * 60 * 1000).unref?.();
