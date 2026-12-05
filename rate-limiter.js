/**
 * UnoAuth — In-Memory Sliding Window Rate Limiter
 * Used for auth endpoints, API protection, and registration
 */

class RateLimiter {
  constructor() {
    this.hits = new Map();
    // Cleanup expired records every 5 minutes
    this.cleanupTimer = setInterval(() => this.cleanup(), 5 * 60 * 1000);
    if (this.cleanupTimer.unref) {
      this.cleanupTimer.unref();
    }
  }

  /**
   * Check and record a hit for key
   * @param {string} key - Identifier (e.g., 'auth:1.2.3.4' or 'user:admin')
   * @param {number} maxRequests - Max requests permitted in window
   * @param {number} windowSeconds - Sliding window duration in seconds
   * @returns {{ limited: boolean, remaining: number, resetInSeconds: number }}
   */
  check(key, maxRequests, windowSeconds) {
    const now = Date.now();
    const windowMs = windowSeconds * 1000;
    const cutoff = now - windowMs;

    let timestamps = this.hits.get(key) || [];
    // Filter out timestamps outside window
    timestamps = timestamps.filter(ts => ts > cutoff);

    if (timestamps.length >= maxRequests) {
      const oldest = timestamps[0];
      const resetInSeconds = Math.ceil((oldest + windowMs - now) / 1000);
      this.hits.set(key, timestamps);
      return {
        limited: true,
        remaining: 0,
        resetInSeconds: Math.max(1, resetInSeconds)
      };
    }

    timestamps.push(now);
    this.hits.set(key, timestamps);

    return {
      limited: false,
      remaining: maxRequests - timestamps.length,
      resetInSeconds: windowSeconds
    };
  }

  peek(key, maxRequests, windowSeconds) {
    const now = Date.now();
    const cutoff = now - (windowSeconds * 1000);
    const timestamps = (this.hits.get(key) || []).filter(ts => ts > cutoff);
    return {
      limited: timestamps.length >= maxRequests,
      remaining: Math.max(0, maxRequests - timestamps.length),
      count: timestamps.length
    };
  }

  reset(key) {
    if (key) {
      this.hits.delete(key);
    } else {
      this.hits.clear();
    }
  }

  cleanup() {
    const now = Date.now();
    for (const [key, timestamps] of this.hits.entries()) {
      const valid = timestamps.filter(ts => now - ts < 3600 * 1000); // 1 hour max retention
      if (valid.length === 0) {
        this.hits.delete(key);
      } else {
        this.hits.set(key, valid);
      }
    }
  }

  destroy() {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }
  }
}

const rateLimiter = new RateLimiter();

module.exports = {
  RateLimiter,
  rateLimiter
};
