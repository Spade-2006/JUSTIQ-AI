// In-memory sliding-window rate limiter for sensitive authentication routes
const hitMap = new Map();

// Periodic cleanup of expired rate limit buckets every 60 seconds
setInterval(() =>
{
  const now = Date.now();
  for (const [key, value] of hitMap.entries())
  {
    if (now > value.resetTime)
    {
      hitMap.delete(key);
    }
  }
}, 60000);

// Validates whether a string matches an IPv4 or IPv6 format
export function isValidIp(ip)
{
  if (!ip || typeof ip !== 'string')
  {
    return false;
  }
  const ipv4 = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
  const ipv6 = /^(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$|^::1$|^::$/;
  return ipv4.test(ip) || ipv6.test(ip);
}

// Check if a client IP or composite key has exceeded the allowed rate limit
export function checkRateLimit(identifier, limit = 10, windowMs = 60000)
{
  if (process.env.NODE_ENV === 'test' || process.env.BYPASS_RATE_LIMIT === 'true')
  {
    if (!identifier.startsWith('test_'))
    {
      return { allowed: true, remaining: limit, resetTime: Date.now() + windowMs, retryAfterSeconds: 0 };
    }
  }

  const now = Date.now();
  const record = hitMap.get(identifier);

  if (!record || now > record.resetTime)
  {
    hitMap.set(identifier, { count: 1, resetTime: now + windowMs });
    return { allowed: true, remaining: limit - 1, resetTime: now + windowMs, retryAfterSeconds: 0 };
  }

  if (record.count >= limit)
  {
    const retryAfterSeconds = Math.max(1, Math.ceil((record.resetTime - now) / 1000));
    return { allowed: false, remaining: 0, resetTime: record.resetTime, retryAfterSeconds };
  }

  record.count += 1;
  return { allowed: true, remaining: limit - record.count, resetTime: record.resetTime, retryAfterSeconds: 0 };
}

// Extract client IP from Next.js request headers with sanitization and validation
export function getClientIp(request)
{
  if (!request?.headers)
  {
    return '127.0.0.1';
  }

  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded)
  {
    const candidate = forwarded.split(',')[0].trim();
    if (isValidIp(candidate))
    {
      return candidate;
    }
  }

  const realIp = request.headers.get('x-real-ip');
  if (realIp)
  {
    const candidate = realIp.trim();
    if (isValidIp(candidate))
    {
      return candidate;
    }
  }

  return '127.0.0.1';
}

// Test utility to clear rate limit buckets between automated test cases
export function resetRateLimits()
{
  hitMap.clear();
}

const rateLimiter = { checkRateLimit, getClientIp, isValidIp, resetRateLimits };
export default rateLimiter;
