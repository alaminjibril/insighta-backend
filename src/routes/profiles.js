const express = require('express');
const { v7: uuidv7 } = require('uuid');
const { Profile } = require('../db');
const { fetchEnrichmentData } = require('../enrichment');
const { authenticate, requireRole } = require('../middleware/auth');
const { requireApiVersion } = require('../middleware/apiVersion');

const router = express.Router();

// ── Global middleware (order matters) ─────────────────────────────────────────
router.use(requireApiVersion);
router.use(authenticate);

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Serialise a single profile document to a plain object. */
function serializeProfile(p) {
    return {
        id: p.id,
        name: p.name,
        gender: p.gender,
        gender_probability: p.gender_probability,
        sample_size: p.sample_size !== undefined ? p.sample_size : null,
        age: p.age,
        age_group: p.age_group,
        country_id: p.country_id,
        country_name: p.country_name,
        country_probability: p.country_probability,
        created_at: p.created_at
    };
}

/**
 * Build the pagination links block.
 * @param {string} basePath  e.g. '/api/profiles' or '/api/profiles/search'
 * @param {object} extraQs   Extra query string key/values (e.g. { q: 'young males' })
 * @param {number} pageNum
 * @param {number} limitNum
 * @param {number} total     Total matching documents
 */
function buildLinks(basePath, extraQs, pageNum, limitNum, total) {
    const totalPages = Math.ceil(total / limitNum) || 1;

    const qs = (page) => {
        const params = new URLSearchParams({ ...extraQs, page, limit: limitNum });
        return `${basePath}?${params.toString()}`;
    };

    return {
        self: qs(pageNum),
        next: pageNum < totalPages ? qs(pageNum + 1) : null,
        prev: pageNum > 1 ? qs(pageNum - 1) : null
    };
}

// ── GET /search ───────────────────────────────────────────────────────────────

router.get('/search', async (req, res) => {
    try {
        let { q, page = 1, limit = 10 } = req.query;

        if (!q || q.trim() === '') {
            return res.status(400).json({ status: 'error', message: 'Unable to interpret query' });
        }

        const queryStr = q.toLowerCase();
        let filter = {};
        let filterExtracted = false;

        if (queryStr.includes('male and female') || queryStr.includes('female and male')) {
            // No gender filter
        } else if (queryStr.includes('females') || queryStr.includes('female')) {
            filter.gender = 'female';
            filterExtracted = true;
        } else if (queryStr.includes('males') || queryStr.includes('male')) {
            filter.gender = 'male';
            filterExtracted = true;
        }

        if (queryStr.includes('young')) {
            filter.age = { $gte: 16, $lte: 24 };
            filterExtracted = true;
        }

        const aboveMatch = queryStr.match(/(?:above|older than)\s+(\d+)/);
        if (aboveMatch) {
            filter.age = { ...filter.age, $gte: parseInt(aboveMatch[1]) };
            filterExtracted = true;
        }

        const belowMatch = queryStr.match(/(?:below|younger than)\s+(\d+)/);
        if (belowMatch) {
            filter.age = { ...filter.age, $lte: parseInt(belowMatch[1]) };
            filterExtracted = true;
        }

        const betweenMatch = queryStr.match(/between\s+(\d+)\s+and\s+(\d+)/);
        if (betweenMatch) {
            filter.age = { $gte: parseInt(betweenMatch[1]), $lte: parseInt(betweenMatch[2]) };
            filterExtracted = true;
        }

        if (queryStr.includes('child') || queryStr.includes('children')) {
            filter.age_group = 'child';
            filterExtracted = true;
        } else if (queryStr.includes('teen') || queryStr.includes('teens') ||
                   queryStr.includes('teenager') || queryStr.includes('teenagers')) {
            filter.age_group = 'teenager';
            filterExtracted = true;
        } else if (queryStr.includes('adult') || queryStr.includes('adults')) {
            filter.age_group = 'adult';
            filterExtracted = true;
        } else if (queryStr.includes('senior') || queryStr.includes('seniors') ||
                   queryStr.includes('elderly')) {
            filter.age_group = 'senior';
            filterExtracted = true;
        }

        const COUNTRY_MAP = {
            "nigeria": "NG", "ghana": "GH", "kenya": "KE", "angola": "AO",
            "ethiopia": "ET", "tanzania": "TZ", "uganda": "UG", "senegal": "SN",
            "cameroon": "CM", "ivory coast": "CI", "cote d'ivoire": "CI",
            "south africa": "ZA", "egypt": "EG", "morocco": "MA", "france": "FR",
            "germany": "DE", "united kingdom": "GB", "uk": "GB", "england": "GB",
            "united states": "US", "usa": "US", "america": "US", "india": "IN",
            "china": "CN", "brazil": "BR", "mexico": "MX", "indonesia": "ID",
            "pakistan": "PK", "bangladesh": "BD", "russia": "RU", "japan": "JP",
            "spain": "ES", "italy": "IT", "portugal": "PT", "netherlands": "NL",
            "canada": "CA", "australia": "AU", "argentina": "AR", "colombia": "CO",
            "dr congo": "CD", "congo": "CG", "mali": "ML", "niger": "NE",
            "burkina faso": "BF", "somalia": "SO", "zimbabwe": "ZW", "zambia": "ZM",
            "rwanda": "RW", "benin": "BJ", "togo": "TG", "sierra leone": "SL",
            "sudan": "SD", "south sudan": "SS", "mozambique": "MZ", "madagascar": "MG"
        };

        for (const [name, code] of Object.entries(COUNTRY_MAP)) {
            if (queryStr.includes(`from ${name}`) || queryStr.includes(`in ${name}`) ||
                queryStr.includes(` ${name} `) || queryStr.startsWith(`${name} `) ||
                queryStr.endsWith(` ${name}`) || queryStr === name) {
                filter.country_id = code;
                filterExtracted = true;
                break;
            }
        }

        if (!filterExtracted) {
            return res.status(400).json({ status: 'error', message: 'Unable to interpret query' });
        }

        const p = Number(page);
        const l = Number(limit);
        if (isNaN(p) || isNaN(l) || !Number.isInteger(p) || !Number.isInteger(l) ||
            p <= 0 || l <= 0) {
            return res.status(422).json({ status: 'error', message: 'Invalid query parameters' });
        }

        const pageNum = parseInt(page);
        const limitNum = Math.min(parseInt(limit), 50);
        const skipNum = (pageNum - 1) * limitNum;

        const [profiles, total] = await Promise.all([
            Profile.find(filter).skip(skipNum).limit(limitNum),
            Profile.countDocuments(filter)
        ]);

        const totalPages = Math.ceil(total / limitNum) || 1;
        const links = buildLinks('/api/profiles/search', { q }, pageNum, limitNum, total);

        return res.status(200).json({
            status: 'success',
            page: pageNum,
            limit: limitNum,
            total: Number(total),
            total_pages: totalPages,
            links,
            data: profiles.map(serializeProfile)
        });

    } catch (error) {
        return res.status(500).json({ status: 'error', message: 'Internal server error' });
    }
});

// ── GET /export ───────────────────────────────────────────────────────────────

router.get('/export', async (req, res) => {
    try {
        let {
            gender, age_group, country_id,
            min_age, max_age,
            min_gender_probability, min_country_probability,
            sort_by = 'created_at', order = 'asc'
        } = req.query;

        let filter = {};

        if (gender) filter.gender = gender.toLowerCase();
        if (age_group) filter.age_group = age_group.toLowerCase();
        if (country_id) filter.country_id = country_id.toUpperCase();

        const numericCheck = [
            { key: 'min_age', val: min_age },
            { key: 'max_age', val: max_age },
            { key: 'min_gender_probability', val: min_gender_probability },
            { key: 'min_country_probability', val: min_country_probability }
        ];

        for (const item of numericCheck) {
            if (item.val !== undefined && item.val !== '') {
                const num = Number(item.val);
                if (isNaN(num)) {
                    return res.status(422).json({ status: 'error', message: 'Invalid query parameters' });
                }
            }
        }

        if (min_age !== undefined && min_age !== '') filter.age = { ...filter.age, $gte: Number(min_age) };
        if (max_age !== undefined && max_age !== '') filter.age = { ...filter.age, $lte: Number(max_age) };
        if (min_gender_probability !== undefined && min_gender_probability !== '') filter.gender_probability = { $gte: Number(min_gender_probability) };
        if (min_country_probability !== undefined && min_country_probability !== '') filter.country_probability = { $gte: Number(min_country_probability) };

        const allowedSort = ['age', 'created_at', 'gender_probability'];
        if (!allowedSort.includes(sort_by)) {
            return res.status(422).json({ status: 'error', message: 'Invalid query parameters' });
        }
        if (order !== 'asc' && order !== 'desc') {
            return res.status(422).json({ status: 'error', message: 'Invalid query parameters' });
        }

        const sortOrder = order === 'asc' ? 1 : -1;
        const sortOption = { [sort_by]: sortOrder };

        const profiles = await Profile.find(filter).sort(sortOption);

        // Build timestamp: YYYYMMDD_HHmmss (UTC)
        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const timestamp =
            `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}` +
            `_${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;

        // Build CSV manually (no external library)
        const COLUMNS = [
            'id', 'name', 'gender', 'gender_probability', 'age', 'age_group',
            'country_id', 'country_name', 'country_probability', 'created_at'
        ];

        /** Escape a CSV cell value: wrap in quotes if it contains comma, quote, or newline. */
        const escapeCell = (val) => {
            const str = val === null || val === undefined ? '' : String(val);
            if (str.includes(',') || str.includes('"') || str.includes('\n')) {
                return `"${str.replace(/"/g, '""')}"`;
            }
            return str;
        };

        const rows = [
            COLUMNS.join(','), // header row
            ...profiles.map(p =>
                COLUMNS.map(col => {
                    if (col === 'created_at') {
                        return escapeCell(p.created_at ? p.created_at.toISOString() : '');
                    }
                    return escapeCell(p[col]);
                }).join(',')
            )
        ];

        const csv = rows.join('\r\n');

        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="profiles_${timestamp}.csv"`);
        return res.status(200).send(csv);

    } catch (error) {
        console.error(error);
        return res.status(500).json({ status: 'error', message: 'Internal server error' });
    }
});

// ── GET / ─────────────────────────────────────────────────────────────────────

router.get('/', async (req, res) => {
    try {
        let {
            gender, age_group, country_id,
            min_age, max_age,
            min_gender_probability, min_country_probability,
            sort_by = 'created_at', order = 'asc',
            page = 1, limit = 10
        } = req.query;

        let filter = {};

        if (gender) filter.gender = gender.toLowerCase();
        if (age_group) filter.age_group = age_group.toLowerCase();
        if (country_id) filter.country_id = country_id.toUpperCase();

        const numericCheck = [
            { key: 'min_age', val: min_age },
            { key: 'max_age', val: max_age },
            { key: 'min_gender_probability', val: min_gender_probability },
            { key: 'min_country_probability', val: min_country_probability },
            { key: 'page', val: page },
            { key: 'limit', val: limit }
        ];

        for (const item of numericCheck) {
            if (item.val !== undefined && item.val !== '') {
                const num = Number(item.val);
                if (isNaN(num)) {
                    return res.status(422).json({ status: 'error', message: 'Invalid query parameters' });
                }
                if (item.key === 'page' || item.key === 'limit') {
                    if (!Number.isInteger(num) || num <= 0) {
                        return res.status(422).json({ status: 'error', message: 'Invalid query parameters' });
                    }
                }
            }
        }

        if (min_age !== undefined && min_age !== '') filter.age = { ...filter.age, $gte: Number(min_age) };
        if (max_age !== undefined && max_age !== '') filter.age = { ...filter.age, $lte: Number(max_age) };
        if (min_gender_probability !== undefined && min_gender_probability !== '') filter.gender_probability = { $gte: Number(min_gender_probability) };
        if (min_country_probability !== undefined && min_country_probability !== '') filter.country_probability = { $gte: Number(min_country_probability) };

        const allowedSort = ['age', 'created_at', 'gender_probability'];
        if (!allowedSort.includes(sort_by)) {
            return res.status(422).json({ status: 'error', message: 'Invalid query parameters' });
        }
        if (order !== 'asc' && order !== 'desc') {
            return res.status(422).json({ status: 'error', message: 'Invalid query parameters' });
        }

        const sortOrder = order === 'asc' ? 1 : -1;
        const sortOption = { [sort_by]: sortOrder };

        const pageNum = parseInt(page);
        const limitNum = Math.min(parseInt(limit), 50);
        const skip = (pageNum - 1) * limitNum;

        const [profiles, total] = await Promise.all([
            Profile.find(filter).sort(sortOption).skip(skip).limit(limitNum),
            Profile.countDocuments(filter)
        ]);

        const totalPages = Math.ceil(total / limitNum) || 1;
        const links = buildLinks('/api/profiles', {}, pageNum, limitNum, total);

        return res.status(200).json({
            status: 'success',
            page: pageNum,
            limit: limitNum,
            total: Number(total),
            total_pages: totalPages,
            links,
            data: profiles.map(serializeProfile)
        });

    } catch (error) {
        return res.status(500).json({ status: 'error', message: 'Internal server error' });
    }
});

// ── POST / (admin only) ───────────────────────────────────────────────────────

router.post('/', requireRole('admin'), async (req, res) => {
    try {
        const rawName = req.body?.name;

        if (rawName === undefined) {
            return res.status(400).json({
                status: 'error',
                message: 'Missing or empty name'
            });
        }

        if (typeof rawName !== 'string') {
            return res.status(422).json({
                status: 'error',
                message: 'Invalid type'
            });
        }

        if (rawName.trim() === '') {
            return res.status(400).json({
                status: 'error',
                message: 'Missing or empty name'
            });
        }

        const name = rawName.trim().toLowerCase();
        const existingProfile = await Profile.findOne({ name });

        if (existingProfile) {
            return res.status(200).json({
                status: 'success',
                message: 'Profile already exists',
                data: existingProfile
            });
        }

        let enrichedData;
        try {
            enrichedData = await fetchEnrichmentData(name);
        } catch (err) {
            return res.status(err.statusCode || 502).json({
                status: 'error',
                message: err.message
            });
        }

        const newProfile = new Profile({
            id: uuidv7(),
            ...enrichedData,
            created_at: new Date()
        });

        await newProfile.save();

        return res.status(201).json({
            status: 'success',
            data: newProfile
        });

    } catch (error) {
        console.error(error);
        return res.status(500).json({
            status: 'error',
            message: 'Internal server error'
        });
    }
});

// ── GET /:id ──────────────────────────────────────────────────────────────────

router.get('/:id', async (req, res) => {
    try {
        const profile = await Profile.findOne({ id: req.params.id });

        if (!profile) {
            return res.status(404).json({
                status: 'error',
                message: 'Profile not found'
            });
        }

        return res.status(200).json({
            status: 'success',
            data: profile
        });

    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Internal server error'
        });
    }
});

// ── DELETE /:id (admin only) ──────────────────────────────────────────────────

router.delete('/:id', requireRole('admin'), async (req, res) => {
    try {
        const deleted = await Profile.findOneAndDelete({ id: req.params.id });

        if (!deleted) {
            return res.status(404).json({
                status: 'error',
                message: 'Profile not found'
            });
        }

        return res.status(204).send();

    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Internal server error'
        });
    }
});

module.exports = router;