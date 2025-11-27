# System Architecture & Flow

## Directory Structure

```
Garment System/
├── backend/
│   ├── db/
│   │   ├── config.js          # PostgreSQL connection
│   │   ├── migrate.js         # Database migration script
│   │   └── seed.sql           # Optional test data
│   ├── routes/
│   │   ├── batches.js         # Batch CRUD & summary
│   │   ├── movements.js       # Forward & Rework movements
│   │   └── stages.js          # Get production stages
│   ├── server.js              # Express server
│   ├── package.json
│   └── .env                   # Database credentials
│
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   │   └── axios.js       # API client
│   │   ├── pages/
│   │   │   ├── Batches.jsx           # List all batches
│   │   │   ├── CreateBatch.jsx       # Create new batch
│   │   │   ├── BatchDetail.jsx       # View batch summary
│   │   │   ├── ForwardMovement.jsx   # Sequential movement
│   │   │   └── ReworkMovement.jsx    # Backward movement
│   │   ├── App.jsx            # Router setup
│   │   ├── main.jsx           # React entry
│   │   └── index.css          # Styles
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
│
├── package.json               # Root scripts
├── README.md                  # Full documentation
├── QUICKSTART.md              # Setup guide
└── .gitignore

```

## Production Flow Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    FORWARD MOVEMENT                         │
│              (Sequential: 1 → 2 → 3 → 4 → 5)                │
└─────────────────────────────────────────────────────────────┘

Cutting(1) ──→ Sewing(2) ──→ Button(3) ──→ Iron(4) ──→ Finish(5)
   ↓              ↓             ↓            ↓
   └──────────────┴─────────────┴────────────┘
              REWORK MOVEMENT
         (Can go to ANY lower stage)

Examples:
  • Iron(4) → Button(3)
  • Iron(4) → Sewing(2)
  • Iron(4) → Cutting(1)
  • Button(3) → Sewing(2)
  • Button(3) → Cutting(1)
  • Sewing(2) → Cutting(1)
```

## Data Flow

```
┌──────────┐      ┌──────────┐      ┌──────────────┐
│  Batch   │──→   │  Stage   │──→   │   Movement   │
│          │      │          │      │   History    │
└──────────┘      └──────────┘      └──────────────┘
     │                 │                    │
     │                 │                    │
     ▼                 ▼                    ▼
┌─────────────────────────────────────────────────┐
│           Batch Summary Calculation             │
│  - Assign Qty (Forward In + Rework In)          │
│  - Good Qty (Forward Out)                       │
│  - Damage Qty (Forward Out)                     │
│  - Rework Qty (Rework Out)                      │
│  - Pending = Assign - Good - Damage - Rework    │
└─────────────────────────────────────────────────┘
```

## API Request Flow

### 1. Create Batch
```
POST /api/batches
{
  "batch_no": "BATCH-001",
  "style": "T-Shirt",
  "color": "Navy Blue",
  "size": "L",
  "initial_qty": 100
}
```

### 2. Forward Movement (Sequential)
```
POST /api/movements/forward
{
  "batch_id": 1,
  "from_stage_id": 1,      // Cutting
  "to_stage_id": 2,        // Sewing (must be seq+1)
  "assign_qty": 95,
  "good_qty": 90,
  "damage_qty": 2,
  "remarks": "Sewing complete"
}
```

### 3. Rework Movement (Any Backward)
```
POST /api/movements/rework
{
  "batch_id": 1,
  "from_stage_id": 4,      // Iron
  "to_stage_id": 2,        // Sewing (ANY lower seq)
  "rework_qty": 10,
  "cause_stage_id": 2,
  "remarks": "Seam alignment issues"
}
```

### 4. Get Batch Summary
```
GET /api/batches/:id/summary

Response:
{
  "batch": { ... },
  "stage_summaries": [
    {
      "stage_name": "Cutting",
      "assign_qty": 100,
      "good_qty": 95,
      "damage_qty": 5,
      "rework_qty": 0,
      "pending_qty": 0
    },
    ...
  ],
  "movement_history": [ ... ]
}
```

## Business Logic Keys

### Forward Movement Validation
✓ to_stage.sequence = from_stage.sequence + 1
✓ good_qty + damage_qty ≤ assign_qty
✓ All quantities ≥ 0

### Rework Movement Validation
✓ to_stage.sequence < from_stage.sequence
✓ rework_qty > 0
✓ rework_qty ≤ available quantity in from_stage
✓ Must provide cause_stage_id and remarks

## Page Navigation

```
┌─────────────┐
│  Batches    │  (List all batches)
│   (Home)    │
└──────┬──────┘
       │
       ├──→ Create Batch ──→ Batch Detail
       │
       └──→ Batch Detail
             ├──→ Forward Movement ──→ Back to Detail
             └──→ Rework Movement ──→ Back to Detail
```
