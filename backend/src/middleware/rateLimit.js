const rateLimit = require('express-rate-limit');

// 20 AI requests per user per 10 minutes. Keyed by user id (requireAuth runs first),
// and the 429 body is JSON so the frontend can show the message.
const aiLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => req.userId,
  message: { error: 'Too many AI requests. Try again in a few minutes.' },
});

module.exports = { aiLimiter };
