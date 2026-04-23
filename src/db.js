const mongoose = require('mongoose');

const connectDB = async () => {
    try {
        if (!process.env.MONGODB_URI) {
            console.error("MONGODB_URI is not defined");
            process.exit(1);
        }
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('MongoDB connected');
    } catch (error) {
        console.error('MongoDB error:', error.message);
        process.exit(1);
    }
};

const profileSchema = new mongoose.Schema({
    id: { type: String, required: true },
    name: { type: String, required: true, unique: true },
    gender: { type: String, required: true },
    gender_probability: { type: Number, required: true },
    sample_size: { type: Number },
    age: { type: Number, required: true },
    age_group: { type: String, required: true },
    country_id: { type: String, required: true },
    country_name: { type: String, required: true },
    country_probability: { type: Number, required: true },
    created_at: { type: Date, default: Date.now }
});

profileSchema.index({ gender: 1 });
profileSchema.index({ age: 1 });
profileSchema.index({ age_group: 1 });
profileSchema.index({ country_id: 1 });
profileSchema.index({ created_at: -1 });
profileSchema.index({ gender_probability: 1 });

profileSchema.set('toJSON', {
    transform: (_, obj) => {
        delete obj._id;
        delete obj.__v;
    }
});

const Profile = mongoose.model('Profile', profileSchema);

module.exports = { connectDB, Profile };


