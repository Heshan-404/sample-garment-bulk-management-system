# 🚀 Quick Start Guide

## Step 1: Verify PostgreSQL is Running

Make sure PostgreSQL is installed and running on your system.

## Step 2: Create Database

Open PostgreSQL (psql or pgAdmin) and run:

```sql
CREATE DATABASE garment_tracking;
```

## Step 3: Configure Database Connection

Edit the file `backend/.env` and update with your PostgreSQL credentials:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=garment_tracking
DB_USER=postgres
DB_PASSWORD=your_actual_password
```

## Step 4: Run Database Migration

Open a terminal in the project folder and run:

```bash
cd backend
npm run db:migrate
```

You should see:
```
✅ Connected to PostgreSQL database
✅ Database tables created successfully
✅ Default stages inserted
```

## Step 5: Start the Application

**Option A: Run both servers together (Recommended)**

From the root folder:
```bash
npm run dev
```

**Option B: Run separately**

Terminal 1 (Backend):
```bash
cd backend
npm run dev
```

Terminal 2 (Frontend):
```bash
cd frontend
npm run dev
```

## Step 6: Access the Application

Open your browser and go to:
```
http://localhost:3000
```

The backend API runs on:
```
http://localhost:5000
```

## 🎯 First Steps in the App

1. **Create a Batch**: Click "New Batch" and fill in the details
2. **Add Forward Movement**: Open the batch and add a forward movement
3. **View Summary**: See the stage-wise breakdown
4. **Add Rework**: If needed, create rework movements to earlier stages

## ⚠️ Troubleshooting

### Database Connection Error
- Make sure PostgreSQL is running
- Check credentials in `backend/.env`
- Verify the database exists: `SELECT datname FROM pg_database;`

### Port Already in Use
- Backend (5000): Change `PORT` in `backend/.env`
- Frontend (3000): Change port in `frontend/vite.config.js`

### Module Not Found
- Run `npm install` in both backend and frontend folders

## 📞 Need Help?

Check the main README.md for detailed documentation and API reference.
