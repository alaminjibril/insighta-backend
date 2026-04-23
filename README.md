# Profile Enrichment API (Backend Wizards - Stage 2)

This project is a complete Node.js + Express + MongoDB REST API built for the Stage 2 Data Persistence & API Design Assessment. It accepts a name, calls three third-party external APIs to evaluate demographic data concurrently, applies classification logic, stores the result in a database, and exposes endpoints to manage that data.

## Features
- **Data Enrichment**: Concurrent integrations with Agify, Genderize, and Nationalize APIs.
- **Classification Engine**: Automatically categorizes ages into demographic groups and determines the maximum probability nationality.
- **Country Mapping**: Automatically maps ISO country codes to full country names.
- **Advanced Filtering & Sorting**: Robust pagination, multi-parameter filtering, and sorting capabilities.
- **Natural Language Search**: Rule-based parsing of natural language queries to find profiles.
- **Idempotency**: Prevents the creation of duplicate records for the same name.
- **Data Persistence**: Uses Mongoose for structured data storage.
- **Seeding System**: Includes a script to pre-populate the database with over 2,000 records.

## Technologies Used
- **Runtime / Framework**: Node.js & Express.js
- **Database / ORM**: MongoDB & Mongoose
- **Identifiers**: UUID v7
- **Environment Management**: dotenv
- **Middleware**: CORS (configured for global `*` access)

---

## Setup & Installation

### Prerequisites
- Node.js installed locally.
- A MongoDB database (Atlas or local).

### 1. Installation
Clone the repository and install all required node modules:
```bash
npm install
```

### 2. Environment Variables
Create a file named `.env` in the root of the project and add:
```env
PORT=3000
MONGODB_URI=your_mongodb_cluster_connection_string
```

### 3. Seeding the Database
To populate your database with seed data, run:
```bash
node seed.js
```
*Note: This will insert records from `profiles_seed.json` while skipping duplicates based on the name.*

### 4. Running the Server
Start the development server:
```bash
npm run dev
```

---

## Endpoints

### 1. Create a Profile
**`POST /api/profiles`**
Creates a new profile using name-based enrichment.
- **Body**: `{ "name": "string" }`
- **Response**: 201 Created (or 200 OK if exists)

### 2. List Profiles (with Filters, Sorting, Pagination)
**`GET /api/profiles`**
Fetches profiles with support for complex queries.

**Filters (Optional):**
- `gender`: male/female
- `age_group`: child/teenager/adult/senior
- `country_id`: ISO code (e.g., NG, US)
- `min_age`: number
- `max_age`: number
- `min_gender_probability`: number (0-1)
- `min_country_probability`: number (0-1)

**Sorting:**
- `sort_by`: `age`, `created_at`, `gender_probability` (default: `created_at`)
- `order`: `asc`, `desc` (default: `asc`)

**Pagination:**
- `page`: positive integer (default: 1)
- `limit`: positive integer, max 50 (default: 10)

### 3. Natural Language Search
**`GET /api/profiles/search?q=...`**
Searches profiles using natural language.

**Example Queries:**
1. `GET /api/profiles/search?q=females from nigeria`
2. `GET /api/profiles/search?q=males above 30 in usa`
3. `GET /api/profiles/search?q=young adults from kenya`
4. `GET /api/profiles/search?q=seniors between 60 and 80`
5. `GET /api/profiles/search?q=teenagers in ghana`

### 4. Get Single Profile
**`GET /api/profiles/:id`**
Fetches a single full profile payload using its `id` (UUID v7).

### 5. Delete Profile
**`DELETE /api/profiles/:id`**
Deletes a specific profile. Returns 204 No Content.

---

## Deployment to Railway (Step by Step)

1. **Push your code** to a GitHub repository.
2. **Login to Railway** (railway.app).
3. Click **"New Project"** -> **"Deploy from GitHub repo"**.
4. Select your repository.
5. Click **"Add Variables"** and enter:
   - `MONGODB_URI`: Your MongoDB Atlas connection string.
   - `PORT`: 3000 (Railway will assign one automatically if left out, but good to define).
6. Railway will automatically detect the `npm start` script and deploy.
7. Once deployed, Railway provides a public URL for your API.

---

## Testing with CURL

**Create Profile:**
```bash
curl -X POST http://localhost:3000/api/profiles -H "Content-Type: application/json" -d '{"name": "John"}'
```

**List Profiles (Filter & Sort):**
```bash
curl "http://localhost:3000/api/profiles?gender=male&sort_by=age&order=desc&limit=5"
```

**Search Profiles:**
```bash
curl "http://localhost:3000/api/profiles/search?q=females%20from%20nigeria"
```

**Get Profile by ID:**
```bash
curl http://localhost:3000/api/profiles/REPLACE_WITH_UUID
```

**Delete Profile:**
```bash
curl -X DELETE http://localhost:3000/api/profiles/REPLACE_WITH_UUID
```
