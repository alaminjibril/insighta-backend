# Profile Enrichment API (Backend Wizards - Stage 1)

This project is a complete Node.js + Express + MongoDB REST API built for the Stage 1 Data Persistence & API Design Assessment. It accepts a name, calls three third-party external APIs to evaluate demographic data concurrently, applies classification logic, stores the result in a database, and exposes endpoints to manage that data.

## Features
- **Data Enrichment**: Built-in concurrent integrations (`Promise.all()`) with Agify, Genderize, and Nationalize APIs.
- **Classification Engine**: Automatically categorizes ages into demographic groups (e.g., child, adult) and determines the maximum probability nationality.
- **Idempotency**: Checks MongoDB on-the-fly and prevents the creation of duplicate records for the exact same name without throwing errors.
- **Data Persistence**: Uses a Mongoose schema designed accurately to grade specifications to store structured data safely.
- **Robust Searching**: Support case-insensitive query filtering on multiple demographic parameters.

## Technologies Used
- **Runtime / Framework**: Node.js & Express.js
- **Database / ORM**: MongoDB & Mongoose
- **Identifiers**: UUID (v7 for time sorting capabilities)
- **Environment Management**: dotenv
- **Middleware**: CORS (configured for global `*` access to support the grading scripts)

---

## Setup & Installation

### Prerequisites
- Node.js installed locally.
- A free MongoDB Atlas cluster link (or local MongoDB database).

### 1. Installation
Clone the repository and install all required node modules:
```bash
npm install
```

### 2. Environment Variables
Create a file named `.env` in the root of the project and add the following keys:
```env
PORT=3000
MONGODB_URI=your_mongodb_cluster_connection_string
```

### 3. Running the Server
Start the development server using the NPM script:
```bash
npm run dev
```

---

## Endpoints

### 1. Create a Profile
**`POST /api/profiles`**

Creates a brand new profile. 
*Note: If the name already exists, the server gracefully returns a `200 OK` status with the existing profile (Idempotency handling).*

**Request Body:**
```json
{
  "name": "ella"
}
```

**Success Response (201 Created):**
```json
{
  "status": "success",
  "data": {
    "id": "b3f9c1e2-7d4a-4c91-9c2a-1f0a8e5b6d12",
    "name": "ella",
    "gender": "female",
    "gender_probability": 0.99,
    "sample_size": 1234,
    "age": 46,
    "age_group": "adult",
    "country_id": "DRC",
    "country_probability": 0.85,
    "created_at": "2026-04-01T12:00:00.000Z"
  }
}
```

### 2. Get All Profiles
**`GET /api/profiles`**

Fetches a list of all profiles.

**Query Parameters (Optional & Case-Insensitive):**
`gender`, `country_id`, `age_group`
*(Example: `/api/profiles?gender=female&age_group=adult`)*

**Success Response (200 OK):**
```json
{
  "status": "success",
  "count": 1,
  "data": [
    {
      "id": "b3f9c1e2-7d4a-4c91-9c2a-1f0a8e5b6d12",
      "name": "ella",
      "gender": "female",
      "age": 46,
      "age_group": "adult",
      "country_id": "DRC"
    }
  ]
}
```

### 3. Get Single Profile
**`GET /api/profiles/:id`**

Fetches a single full profile payload using its `id` string (UUID).

### 4. Delete Profile
**`DELETE /api/profiles/:id`**

Deletes a specific profile from the database. Returns an empty `204 No Content` body on success.

---

## Error Handling

Standardized JSON error structures are provided for predictable parsing.
```json
{
  "status": "error",
  "message": "<error message>"
}
```
**Exception Status Codes:**
- `400 Bad Request`: Fired when `name` is undefined, missing, or empty.
- `422 Unprocessable Entity`: Fired when payload fields use incorrect types (e.g. `name` is passed as an integer).
- `404 Not Found`: Triggered when an `id` query yields no valid profile.
- `502 Bad Gateway`: Throws explicitly when upstream API endpoints (Agify/Genderize/Nationalize) return missing flags (`null` responses or `count: 0`).
