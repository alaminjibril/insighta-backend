require('dotenv').config();
const fs = require('fs');
const mongoose = require('mongoose');
const { v7: uuidv7 } = require('uuid');
const { connectDB, Profile } = require('./src/db');

async function seed() {
    try {
        await connectDB();

        const data = JSON.parse(fs.readFileSync('./profiles_seed.json', 'utf8'));
        const profiles = data.profiles;

        let seededCount = 0;
        let skippedCount = 0;

        for (const record of profiles) {
            const fullDoc = {
                id: uuidv7(),
                name: record.name,
                gender: record.gender,
                gender_probability: record.gender_probability,
                age: record.age,
                age_group: record.age_group,
                country_id: record.country_id,
                country_name: record.country_name,
                country_probability: record.country_probability,
                created_at: new Date().toISOString()
            };

            const result = await Profile.updateOne(
                { name: record.name },
                { $setOnInsert: fullDoc },
                { upsert: true }
            );

            if (result.upsertedCount > 0) {
                seededCount++;
            } else {
                skippedCount++;
            }
        }

        console.log(`Done. Seeded: ${seededCount} | Skipped (duplicates): ${skippedCount}`);

    } catch (error) {
        console.error('Seeding error:', error);
    } finally {
        await mongoose.disconnect();
    }
}

seed();
