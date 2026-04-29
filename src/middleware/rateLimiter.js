const rateLimit = require('express-rate-limit');

/**
 * authLimiter — 10 requests per minute for /auth/* routes.
 */
const authLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
        return res.status(429).json({
            status: 'error',
            message: 'Too many requests'
        });
    }
});

/**
 * apiLimiter — 60 requests per minute for /api/* routes.
 * Key is per authenticated user (falls back to IP).
 */
const apiLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
        // Use authenticated user id if available, else fall back to IP
        return req.user?.id || req.ip;
    },
    handler: (req, res) => {
        return res.status(429).json({
            status: 'error',
            message: 'Too many requests'
        });
    }
});

module.exports = { authLimiter, apiLimiter };
