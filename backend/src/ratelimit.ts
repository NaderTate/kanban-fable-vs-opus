// In-memory sliding-window rate limiting. Counters need not survive restart, so
// no persistence. Enforced server-side so it holds against direct API calls.

interface Window {
  hits: number[];
}

class SlidingWindow {
  private store = new Map<string, Window>();
  constructor(
    private readonly max: number,
    private readonly windowMs: number
  ) {}

  private prune(w: Window): void {
    const cutoff = Date.now() - this.windowMs;
    w.hits = w.hits.filter((t) => t > cutoff);
  }

  /** Count recent events for a key without recording a new one. */
  isBlocked(key: string): boolean {
    const w = this.store.get(key);
    if (!w) return false;
    this.prune(w);
    return w.hits.length >= this.max;
  }

  /** Record an event. Returns false if this event crosses the threshold. */
  hit(key: string): boolean {
    let w = this.store.get(key);
    if (!w) {
      w = { hits: [] };
      this.store.set(key, w);
    }
    this.prune(w);
    w.hits.push(Date.now());
    return w.hits.length <= this.max;
  }

  clear(key: string): void {
    this.store.delete(key);
  }

  retryAfterSec(): number {
    return Math.ceil(this.windowMs / 1000);
  }
}

// Failed logins: 5 within 15 minutes, keyed per-account AND per-IP (R15).
export const loginLimiter = new SlidingWindow(5, 15 * 60 * 1000);

// Invitation sends: 20 within 1 hour, keyed per inviting member (R15).
export const inviteLimiter = new SlidingWindow(20, 60 * 60 * 1000);

export function clientIp(req: { ip?: string; headers: Record<string, unknown> }): string {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.length > 0) return fwd.split(",")[0]!.trim();
  return req.ip ?? "unknown";
}
