const jwt = require('jsonwebtoken');
const { User } = require('../db');

// /**
//  * authenticate
//  * Validates the Bearer access token and attaches the user to req.user.
//  
async function authenticate(req, res, next) {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({
                status: 'error',
                message: 'Authentication required'
            });
        }

        const token = authHeader.split(' ')[1];

        let payload;
        try {
            payload = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
        } catch (_) {
            return res.status(401).json({
                status: 'error',
                message: 'Invalid or expired token'
            });
        }

        if (payload.type !== 'access') {
            return res.status(401).json({
                status: 'error',
                message: 'Invalid or expired token'
            });
        }

        const user = await User.findOne({ id: payload.userId });

        if (!user) {
            return res.status(401).json({
                status: 'error',
                message: 'Invalid or expired token'
            });
        }

        if (!user.is_active) {
            return res.status(403).json({
                status: 'error',
                message: 'Account disabled'
            });
        }

        req.user = user;
        return next();

    } catch (error) {
        console.error('Auth middleware error:', error);
        return res.status(500).json({
            status: 'error',
            message: 'Internal server error'
        });
    }
}

/**
 * requireRole(...roles)
 * Factory that returns a middleware restricting access to the given roles.
 * Must be used after `authenticate`.
 *
 * @param {...string} roles - Allowed roles, e.g. requireRole('admin')
 */
function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({
                status: 'error',
                message: 'Insufficient permissions'
            });
        }
        return next();
    };
}

module.exports = { authenticate, requireRole };
