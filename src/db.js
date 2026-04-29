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

// ── Profile ──────────────────────────────────────────────────────────────────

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

profileSchema.set('toJSON', {
    transform: (_, obj) => {
        delete obj._id;
        delete obj.__v;
    }
});

const Profile = mongoose.model('Profile', profileSchema);

// ── User ─────────────────────────────────────────────────────────────────────

const userSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    github_id: { type: String, required: true, unique: true },
    username: { type: String, required: true },
    email: { type: String },
    avatar_url: { type: String },
    role: { type: String, enum: ['admin', 'analyst'], default: 'analyst' },
    is_active: { type: Boolean, default: true },
    last_login_at: { type: Date },
    created_at: { type: Date, default: Date.now }
});

userSchema.set('toJSON', {
    transform: (_, obj) => {
        delete obj._id;
        delete obj.__v;
    }
});

const User = mongoose.model('User', userSchema);

// ── RefreshToken ──────────────────────────────────────────────────────────────

const refreshTokenSchema = new mongoose.Schema({
    token: { type: String, required: true, unique: true },
    user_id: { type: String, required: true },
    expires_at: { type: Date, required: true },
    is_used: { type: Boolean, default: false },
    created_at: { type: Date, default: Date.now }
});

refreshTokenSchema.set('toJSON', {
    transform: (_, obj) => {
        delete obj._id;
        delete obj.__v;
    }
});

const RefreshToken = mongoose.model('RefreshToken', refreshTokenSchema);

module.exports = { connectDB, Profile, User, RefreshToken };
