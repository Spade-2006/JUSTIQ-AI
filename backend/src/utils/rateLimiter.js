/**
 * In-memory sliding-window rate limiter for sensitive authentication routes.
 * Mitigates brute-force and credential-stuffing attacks per client IP or composite key.
 *
 * NOTE FOR MULTI-SERVER / CLUSTER DEPLOYMENTS:
 * This implementation stores counters in Node.js process memory. In a distributed multi-instance
 * or serverless environment (e.g. Kubernetes, multi-region), an external shared store
 * (such as Redis or Upstash) is recommended to enforce global rate limits across all nodes.
 */

const hitMap = new Map();

// Periodic cleanup of expired rate limit buckets every 60 seconds
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of hitMap.entries()) {
    if (now > value.resetTime) {
      hitMap.delete(key);
    }
  }
}, 60000);

/**
 * Validates whether a string matches an IPv4 or IPv6 format.
 * Prevents header-based format injection attacks.
 * 
 * @param {string} ip
 * @returns {boolean}
 */
export function isValidIp(ip) {
  if (!ip || typeof ip !== 'string') return false;
  const ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
  const ipv6Regex = /^(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$|^::1$|^::$/;
  return ipv4Regex.test(ip) || ipv6Regex.test(ip);
}

/**
 * Check if a client IP or composite key has exceeded the allowed rate limit.
 * 
 * @param {string} identifier - e.g. client IP or composite key (login:ip)
 * @param {number} [limit=10] - Maximum requests allowed in window
 * @param {number} [windowMs=60000] - Window size in ms (default 1 minute)
 * @returns {{ allowed: boolean, remaining: number, resetTime: number, retryAfterSeconds: number }}
 */
export function checkRateLimit(identifier, limit = 10, windowMs = 60000) {
  if (process.env.NODE_ENV === 'test' || process.env.BYPASS_RATE_LIMIT === 'true') {
    // When BYPASS_RATE_LIMIT is set or in test mode, allow except for explicit test_ identifiers
    if (!identifier.startsWith('test_')) {
      return {
        allowed: true,
        remaining: limit,
        resetTime: Date.now() + windowMs,
        retryAfterSeconds: 0,
      };
    }
  }

  const now = Date.now();
  const record = hitMap.get(identifier);

  if (!record || now > record.resetTime) {
    hitMap.set(identifier, {
      count: 1,
      resetTime: now + windowMs,
    });
    return {
      allowed: true,
      remaining: limit - 1,
      resetTime: now + windowMs,
      retryAfterSeconds: 0,
    };
  }

  if (record.count >= limit) {
    const retryAfterSeconds = Math.max(1, Math.ceil((record.resetTime - now) / 1000));
    return {
      allowed: false,
      remaining: 0,
      resetTime: record.resetTime,
      retryAfterSeconds,
    };
  }

  record.count += 1;
  return {
    allowed: true,
    remaining: limit - record.count,
    resetTime: record.resetTime,
    retryAfterSeconds: 0,
  };
}

/**
 * Extract client IP from Next.js request headers with sanitization and validation.
 * 
 * @param {Request} request
 * @returns {string} Sanitized IP address
 */
export function getClientIp(request) {
  if (!request || !request.headers) return '127.0.0.1';

  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded.split(',');
    const candidate = parts[0].trim();
    if (isValidIp(candidate)) {
      return candidate;
    }
  }

  const realIp = request.headers.get('x-real-ip');
  if (realIp) {
    const candidate = realIp.trim();
    if (isValidIp(candidate)) {
      return candidate;
    }
  }

  return '127.0.0.1';
}

/**
 * Test utility to clear rate limit buckets between automated test cases.
 */
export function resetRateLimits() {
  hitMap.clear();
}

const rateLimiter = {
  checkRateLimit,
  getClientIp,
  isValidIp,
  resetRateLimits,
};

export default rateLimiter;
