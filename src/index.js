require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { connectDB } = require('./db');
const profilesRouter = require('./routes/profiles');

// Initialize the Express app
const app = express();
const PORT = process.env.PORT || 3000;

// Enable CORS allowing all origins as requested
app.use(cors());
app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    next();
});

// Middleware to parse incoming JSON in request bodies
app.use(express.json());

// Connect to MongoDB Database
connectDB();

// Register the routes handler on the /api/profiles path
app.use('/api/profiles', profilesRouter);

// Start the server
app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
