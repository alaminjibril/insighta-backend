const express = require('express');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { v7: uuidv7 } = require('uuid');
const { User, RefreshToken } = require('../db');

const router = express.Router();

// In-memory state store (OAuth CSRF protection)
const stateStore = new Map();

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Issue a signed JWT access token (3 min TTL).
 */
function issueAccessToken(user) {
    return jwt.sign(
        { userId: user.id, role: user.role, type: 'access' },
        process.env.JWT_ACCESS_SECRET,
        { expiresIn: '3m' }
    );
}

/**
 * Issue a signed JWT refresh token (5 min TTL) and persist it to MongoDB.
 */
async function issueRefreshToken(user) {
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // now + 5 min
    const token = jwt.sign(
        { userId: user.id, type: 'refresh' },
        process.env.JWT_REFRESH_SECRET,
        { expiresIn: '5m' }
    );

    await RefreshToken.create({
        token,
        user_id: user.id,
        expires_at: expiresAt,
        is_used: false
    });

    return token;
}

// ── GET /auth/github ──────────────────────────────────────────────────────────

router.get('/github', (req, res) => {
    const state = crypto.randomBytes(16).toString('hex');

    // Store state with 10-min TTL for cleanup
    stateStore.set(state, { createdAt: Date.now() });

    // Clean up states older than 10 minutes
    for (const [key, val] of stateStore.entries()) {
        if (Date.now() - val.createdAt > 10 * 60 * 1000) {
            stateStore.delete(key);
        }
    }

    const params = new URLSearchParams({
        client_id: process.env.GITHUB_CLIENT_ID,
        redirect_uri: process.env.GITHUB_CALLBACK_URL,
        scope: 'read:user user:email',
        state
    });

    return res.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
});

// ── GET /auth/github/callback ─────────────────────────────────────────────────

router.get('/github/callback', async (req, res) => {
    try {
        const { code, state, cli, port } = req.query;

        // Validate state
        if (!state || !stateStore.has(state)) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid state parameter'
            });
        }
        stateStore.delete(state);

        // Exchange code for GitHub access token
        const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify({
                client_id: process.env.GITHUB_CLIENT_ID,
                client_secret: process.env.GITHUB_CLIENT_SECRET,
                code,
                redirect_uri: process.env.GITHUB_CALLBACK_URL
            })
        });

        const tokenData = await tokenRes.json();

        if (tokenData.error || !tokenData.access_token) {
            return res.status(400).json({
                status: 'error',
                message: tokenData.error_description || 'Failed to exchange code for token'
            });
        }

        const githubToken = tokenData.access_token;

        // Fetch GitHub user profile and emails in parallel
        const [userRes, emailsRes] = await Promise.all([
            fetch('https://api.github.com/user', {
                headers: {
                    'Authorization': `Bearer ${githubToken}`,
                    'Accept': 'application/vnd.github+json'
                }
            }),
            fetch('https://api.github.com/user/emails', {
                headers: {
                    'Authorization': `Bearer ${githubToken}`,
                    'Accept': 'application/vnd.github+json'
                }
            })
        ]);

        const githubUser = await userRes.json();
        const githubEmails = await emailsRes.json();

        // Extract primary verified email
        let primaryEmail = null;
        if (Array.isArray(githubEmails)) {
            const primary = githubEmails.find(e => e.primary && e.verified);
            primaryEmail = primary ? primary.email : (githubEmails[0]?.email || null);
        }

        // Find or create user by github_id
        let user = await User.findOne({ github_id: String(githubUser.id) });

        if (!user) {
            user = await User.create({
                id: uuidv7(),
                github_id: String(githubUser.id),
                username: githubUser.login,
                email: primaryEmail,
                avatar_url: githubUser.avatar_url,
                role: 'analyst',
                is_active: true,
                last_login_at: new Date()
            });
        } else {
            // Update mutable fields on every login
            user.username = githubUser.login;
            if (primaryEmail) user.email = primaryEmail;
            user.avatar_url = githubUser.avatar_url;
            user.last_login_at = new Date();
            await user.save();
        }

        // Guard disabled accounts
        if (!user.is_active) {
            return res.redirect(
                `${process.env.FRONTEND_URL}?error=account_disabled`
            );
        }

        // Issue tokens
        const accessToken = issueAccessToken(user);
        const refreshToken = await issueRefreshToken(user);

        // CLI flow
        if (cli === 'true') {
            const callbackPort = port || '9876';
            return res.redirect(
                `http://localhost:${callbackPort}/callback?access_token=${accessToken}&refresh_token=${refreshToken}`
            );
        }

        // Web flow
        return res.redirect(
            `${process.env.FRONTEND_URL}/auth/callback?access_token=${accessToken}&refresh_token=${refreshToken}`
        );

    } catch (error) {
        console.error('GitHub callback error:', error);
        return res.status(500).json({
            status: 'error',
            message: 'Internal server error'
        });
    }
});

// ── POST /auth/refresh ────────────────────────────────────────────────────────

router.post('/refresh', async (req, res) => {
    try {
        const { refresh_token } = req.body;

        if (!refresh_token) {
            return res.status(401).json({
                status: 'error',
                message: 'Invalid or expired refresh token'
            });
        }

        // Verify JWT signature & expiry
        let payload;
        try {
            payload = jwt.verify(refresh_token, process.env.JWT_REFRESH_SECRET);
        } catch (_) {
            return res.status(401).json({
                status: 'error',
                message: 'Invalid or expired refresh token'
            });
        }

        if (payload.type !== 'refresh') {
            return res.status(401).json({
                status: 'error',
                message: 'Invalid or expired refresh token'
            });
        }

        // Validate token record in DB
        const tokenRecord = await RefreshToken.findOne({ token: refresh_token });

        if (!tokenRecord || tokenRecord.is_used || tokenRecord.expires_at < new Date()) {
            return res.status(401).json({
                status: 'error',
                message: 'Invalid or expired refresh token'
            });
        }

        // Invalidate the used token
        tokenRecord.is_used = true;
        await tokenRecord.save();

        // Load user
        const user = await User.findOne({ id: payload.userId });
        if (!user || !user.is_active) {
            return res.status(401).json({
                status: 'error',
                message: 'Invalid or expired refresh token'
            });
        }

        // Issue fresh tokens
        const newAccessToken = issueAccessToken(user);
        const newRefreshToken = await issueRefreshToken(user);

        return res.status(200).json({
            status: 'success',
            access_token: newAccessToken,
            refresh_token: newRefreshToken
        });

    } catch (error) {
        console.error('Refresh error:', error);
        return res.status(500).json({
            status: 'error',
            message: 'Internal server error'
        });
    }
});

// ── POST /auth/logout ─────────────────────────────────────────────────────────

router.post('/logout', async (req, res) => {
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

        // Invalidate all active refresh tokens for this user
        await RefreshToken.updateMany(
            { user_id: payload.userId, is_used: false },
            { $set: { is_used: true } }
        );

        return res.status(200).json({
            status: 'success',
            message: 'Logged out successfully'
        });

    } catch (error) {
        console.error('Logout error:', error);
        return res.status(500).json({
            status: 'error',
            message: 'Internal server error'
        });
    }
});

// ── GET /auth/me ──────────────────────────────────────────────────────────────

router.get('/me', async (req, res) => {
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

        return res.status(200).json({
            status: 'success',
            data: {
                id: user.id,
                username: user.username,
                email: user.email,
                avatar_url: user.avatar_url,
                role: user.role,
                last_login_at: user.last_login_at
            }
        });

    } catch (error) {
        console.error('Me error:', error);
        return res.status(500).json({
            status: 'error',
            message: 'Internal server error'
        });
    }
});

module.exports = router;
