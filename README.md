# Garment Tracking System 👕

A production tracking system for garment manufacturing with React frontend and Node.js backend.

## 🎯 Features

- **Batch Management**: Create and track garment batches with style, color, size
- **Forward Movement**: Track sequential production stages (Cutting → Sewing → Button → Iron → Finish)
- **Rework Movement**: Move items backward to ANY earlier stage for rework
- **Real-time Summary**: View quantities at each stage (Assign, Good, Damage, Rework, Pending)
- **Movement History**: Complete audit trail of all movements

## 🛠 Tech Stack

- **Frontend**: React 18, React Router, Axios, Vite
- **Backend**: Node.js, Express, PostgreSQL
- **Database**: PostgreSQL

## 📋 Prerequisites

- Node.js (v16 or higher)
- PostgreSQL (v12 or higher)
- npm or yarn

## 🚀 Setup Instructions

### 1. Install Dependencies

```bash
# Install all dependencies (root + backend + frontend)
npm run install-all
```

### 2. Database Setup

Create a PostgreSQL database:

```sql
CREATE DATABASE garment_tracking;
```

Update the database credentials in `backend/.env`:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=garment_tracking
DB_USER=postgres
DB_PASSWORD=your_password
```

### 3. Run Database Migrations

```bash
cd backend
npm run db:migrate
```

This will create the necessary tables and insert default production stages.

### 4. Start the Application

**Option 1: Run everything together**
```bash
npm run dev
```

**Option 2: Run separately**

Terminal 1 - Backend:
```bash
cd backend
npm run dev
```

Terminal 2 - Frontend:
```bash
cd frontend
npm run dev
```

The application will be available at:
- Frontend: http://localhost:3000
- Backend API: http://localhost:5000

## 📊 Database Schema

### Tables

**batches**
- id, batch_no, style, color, size, initial_qty, created_at

**stages**
- id, name, sequence (1-5)

**stage_movements**
- id, batch_id, movement_type (FORWARD/REWORK)
- from_stage_id, to_stage_id
- Forward: assign_qty, good_qty, damage_qty
- Rework: rework_qty, cause_stage_id
- remarks, created_at

## 🔄 Business Logic

### Forward Movement
- Must follow sequential order: Cutting (1) → Sewing (2) → Button (3) → Iron (4) → Finish (5)
- Admin enters: Assign Qty, Good Qty, Damage Qty
- Pending = Assign - Good - Damage

### Rework Movement
- Can go to ANY stage with lower sequence number
- Examples: Iron → Button, Iron → Cutting, Sewing → Cutting
- Admin enters: Rework Qty, Cause Stage, Remarks
- Deducts from current stage, adds to target stage

## 📡 API Endpoints

### Batches
- `GET /api/batches` - Get all batches
- `GET /api/batches/:id` - Get single batch
- `POST /api/batches` - Create new batch
- `GET /api/batches/:id/summary` - Get batch summary with stage breakdown

### Movements
- `POST /api/movements/forward` - Create forward movement
- `POST /api/movements/rework` - Create rework movement
- `GET /api/movements/batch/:batchId` - Get all movements for a batch

### Stages
- `GET /api/stages` - Get all production stages

## 📱 Usage Guide

### 1. Create a Batch
1. Navigate to "New Batch"
2. Enter batch details (Batch No, Style, Color, Size, Initial Qty)
3. Click "Create Batch"

### 2. Forward Movement
1. Open a batch detail page
2. Click "+ Forward Movement"
3. Select from/to stages (sequential)
4. Enter quantities
5. Submit

### 3. Rework Movement
1. Open a batch detail page
2. Click "↩ Rework Movement"
3. Select current stage (From Stage)
4. Select ANY earlier stage (To Stage)
5. Enter rework quantity and cause
6. Add remarks describing the issue
7. Submit

### 4. View Summary
The batch detail page shows:
- Current quantities at each stage
- Complete movement history
- Color-coded badges for easy tracking

## 🎨 Features Highlights

✅ Single Admin User (No authentication complexity)
✅ Manual entry from paper records
✅ Forward path: Strict sequential order
✅ Backward path: ANY lower sequence stage
✅ Auto-calculation of pending quantities
✅ Complete movement history
✅ Real-time stage summaries
✅ Validation of quantities
✅ Error handling and user feedback

## 📝 License

MIT

## 👥 Support

For issues or questions, please create an issue in the repository.
