/**
 * Request logger middleware.
 * Logs each request in the format:
 *   [2026-04-01T12:00:00.000Z] POST /api/profiles 201 45ms
 */
function logger(req, res, next) {
    const start = Date.now();

    res.on('finish', () => {
        const duration = Date.now() - start;
        const timestamp = new Date().toISOString();
        console.log(`[${timestamp}] ${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`);
    });

    return next();
}

module.exports = { logger };
