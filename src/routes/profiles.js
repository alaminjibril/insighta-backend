const express = require('express');
const { v7: uuidv7 } = require('uuid');
const { Profile } = require('../db');
const { fetchEnrichmentData } = require('../enrichment');

const router = express.Router();

/**
 * 1. POST /api/profiles
 */
router.post('/', async (req, res) => {
    try {
        const rawName = req.body?.name;

        // Validate missing body or missing name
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

        // Check if profile exists (idempotency)
        const existingProfile = await Profile.findOne({ name });

        if (existingProfile) {
            return res.status(200).json({
                status: 'success',
                message: 'Profile already exists',
                data: existingProfile
            });
        }

        // Fetch external APIs
        let enrichedData;

        try {
            enrichedData = await fetchEnrichmentData(name);
        } catch (err) {
            return res.status(err.statusCode || 502).json({
                status: 'error',
                message: err.message
            });
        }

        // Create profile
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

/**
 * 2. GET /api/profiles
 */
router.get('/', async (req, res) => {
    try {
        const { gender, country_id, age_group } = req.query;

        let filter = {};

        if (gender) filter.gender = gender.toLowerCase();
        if (country_id) filter.country_id = country_id.toUpperCase();
        if (age_group) filter.age_group = age_group.toLowerCase();

        const profiles = await Profile.find(filter);

        return res.status(200).json({
            status: 'success',
            count: profiles.length,
            data: profiles.map(p => ({
                id: p.id,
                name: p.name,
                gender: p.gender,
                age: p.age,
                age_group: p.age_group,
                country_id: p.country_id
            }))
        });

    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Internal server error'
        });
    }
});

/**
 * 3. GET /api/profiles/:id
 */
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

/**
 * 4. DELETE /api/profiles/:id
 */
router.delete('/:id', async (req, res) => {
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