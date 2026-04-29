
//  requireApiVersion middleware
// Every request to /api/profiles/* must include the header:
//   X-API-Version: 1

function requireApiVersion(req, res, next) {
    const version = req.headers['x-api-version'];

    if (!version || version.trim() !== '1') {
        return res.status(400).json({
            status: 'error',
            message: 'API version header required'
        });
    }

    return next();
}

module.exports = { requireApiVersion };
