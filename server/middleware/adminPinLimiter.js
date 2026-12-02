const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 5;

// Map<key, { count: number, resetAt: number }>
const attempts = new Map();

function getClientKey(req) {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = typeof forwarded === 'string' && forwarded.length > 0
    ? forwarded.split(',')[0].trim()
    : (req.ip || req.socket?.remoteAddress || 'unknown');
  return `${ip}:${req.path}`;
}

// Periodically clean up expired buckets to avoid unbounded memory growth
const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of attempts.entries()) {
    if (entry.resetAt <= now) {
      attempts.delete(key);
    }
  }
}, WINDOW_MS);
cleanupInterval.unref?.();

/**
 * Rate limiter specifically for admin PIN endpoints (/verify-pin and /change-pin).
 * Blocks after MAX_ATTEMPTS failed attempts within WINDOW_MS.
 */
exports.adminPinLimiter = (req, res, next) => {
  const key = getClientKey(req);
  const now = Date.now();
  let entry = attempts.get(key);

  if (entry && entry.resetAt <= now) {
    attempts.delete(key);
    entry = null;
  }

  if (entry && entry.count >= MAX_ATTEMPTS) {
    const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    const retryAfterMin = Math.ceil(retryAfterSec / 60);
    res.setHeader('Retry-After', String(retryAfterSec));
    return res.status(429).json({
      success: false,
      message: `Too many failed PIN attempts. Try again in ${retryAfterMin} minute${retryAfterMin === 1 ? '' : 's'}.`
    });
  }

  req.recordFailedPinAttempt = () => {
    const currentNow = Date.now();
    const current = attempts.get(key);
    if (!current || current.resetAt <= currentNow) {
      attempts.set(key, { count: 1, resetAt: currentNow + WINDOW_MS });
      return MAX_ATTEMPTS - 1;
    }
    current.count += 1;
    return Math.max(0, MAX_ATTEMPTS - current.count);
  };

  req.clearPinAttempts = () => {
    attempts.delete(key);
  };

  next();
};
