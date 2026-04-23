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
- `sort_by`: `age`, `created_at`, or `gender_probability` (default: `created_at`)
- `order`: `asc` or `desc` (default: `asc`)

**Pagination:**
- `page`: positive integer (default: 1)
- `limit`: positive integer, max 50 (default: 10)

Response format:
```json
{
  "status": "success",
  "page": 1,
  "limit": 10,
  "total": 2026,
  "data": [ ... ]
}
```

### 3. Natural Language Search
**`GET /api/profiles/search?q=...`**
Searches profiles using a rule-based natural language parser. It supports `page` and `limit` parameters for pagination.

**Example Queries:**
1. `GET /api/profiles/search?q=young males from nigeria` (Gender: male, Age: 16-24, Country: NG)
2. `GET /api/profiles/search?q=females above 30` (Gender: female, Min Age: 30)
3. `GET /api/profiles/search?q=people from angola` (Country: AO)
4. `GET /api/profiles/search?q=adult males from kenya` (Gender: male, Age Group: adult, Country: KE)
5. `GET /api/profiles/search?q=male and female teenagers above 17` (Age Group: teenager, Min Age: 17)

---

## Deployment to Railway (Step by Step)

1. **GitHub Setup**: Push your code to a GitHub repository. Ensure `package.json` has `"start": "node src/index.js"`.
2. **Railway Project**: Go to [Railway.app](https://railway.app), login, and click **"New Project"**.
3. **Deploy**: Select **"Deploy from GitHub repo"** and choose your repository.
4. **Environment Variables**:
   - Go to the **Variables** tab of your new service.
   - Click **"New Variable"** and add `MONGODB_URI` with your MongoDB Atlas connection string.
   - Click **"New Variable"** and add `PORT` with `3000` (though Railway usually handles this).
5. **Database Seeding**: Once deployed, you can run the seed script on your remote database by setting the local `.env` to point to your production DB and running `node seed.js` locally, or by using Railway's terminal to run `node seed.js`.
6. **Public URL**: Railway will generate a domain (e.g., `xxx.up.railway.app`). Use this for testing your endpoints.

---

## Testing with CURL

**Create Profile:**
```bash
curl -X POST http://localhost:3000/api/profiles -H "Content-Type: application/json" -d '{"name": "Ella"}'
```

**List Profiles (Filter & Sort):**
```bash
curl "http://localhost:3000/api/profiles?gender=female&min_age=20&sort_by=age&order=asc&limit=5"
```

**Search Profiles:**
```bash
curl "http://localhost:3000/api/profiles/search?q=young%20males%20from%20nigeria&limit=5"
```

**Get Profile by ID:**
```bash
curl http://localhost:3000/api/profiles/REPLACE_WITH_UUID_V7
```

**Delete Profile:**
```bash
curl -X DELETE http://localhost:3000/api/profiles/REPLACE_WITH_UUID_V7
```
