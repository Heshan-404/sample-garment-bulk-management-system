# 🔄 NEW WORKFLOW: Completion + Transfer System

## What Changed?

### OLD System (Before):
- **Forward Movement** = Complete items + Automatically move to next stage (1 action)

### NEW System (Now):
- **Complete** = Finish items at current stage, they STAY at that stage ✅
- **Transfer** = Separate action to move finished items to next stage ✅

---

## Why This Change?

This matches real production scenarios where:
- Items are finished but waiting for quality check
- Items are finished but next stage isn't ready yet
- Better control over staging and batching

---

## New Transaction Types

### 1️⃣ ASSIGN
**When:** Initial assignment of items to a stage
**Example:** Assign 400 units to Cutting stage

```
Cutting Stage:
Assigned: 400
Pending: 400
```

### 2️⃣ COMPLETION
**When:** Mark items as finished/damaged AT the current stage (they STAY there)
**Example:** Complete 400 pending → 300 finished, 100 damage

```
Cutting Stage:
Assigned: 400
Pending: 0
Finished: 300 ← STAYS at Cutting!
Damage: 100
Available to Transfer: 300
```

### 3️⃣ TRANSFER
**When:** Move finished items to the NEXT stage
**Example:** Transfer 200 finished items from Cutting → Sewing

```
Cutting Stage:
Finished: 300
Transferred: 200
Available: 100 ← Remaining

Sewing Stage:
Assigned: 200 ← Received!
Pending: 200
```

### 4️⃣ REWORK
**When:** Send finished items back to an earlier stage
**Example:** Send 50 items from Sewing → Cutting

```
Sewing Stage:
Finished: 200
Reworked: 50
Available: 150

Cutting Stage:
Assigned: 50 (from rework)
```

---

## Complete Example Workflow

### Step 1: Create Batch
```
BATCH-001
Sizes: S=20, M=50, L=80
```

### Step 2: Assign to Cutting (Size L)
```
POST /api/transactions/assign
{
  batch_id: 1,
  size: "L",
  stage_id: 1,  // Cutting
  assign_qty: 80
}

Result:
Cutting (L):
- Assigned: 80
- Pending: 80
```

### Step 3: Complete at Cutting
```
POST /api/transactions/complete
{
  batch_id: 1,
  size: "L",
  stage_id: 1,  // Cutting
  finished_qty: 75,
  damage_qty: 5
}

Result:
Cutting (L):
- Assigned: 80
- Pending: 0
- Finished: 75 ← Stays at Cutting!
- Damage: 5
- Available to Transfer: 75
```

### Step 4: Transfer to Sewing
```
POST /api/transactions/transfer
{
  batch_id: 1,
  size: "L",
  stage_id: 1,      // From Cutting
  to_stage_id: 2,   // To Sewing
  transfer_qty: 50
}

Result:
Cutting (L):
- Finished: 75
- Transferred: 50
- Available: 25 ← Can transfer more later!

Sewing (L):
- Assigned: 50
- Pending: 50
```

### Step 5: Complete at Sewing
```
POST /api/transactions/complete
{
  batch_id: 1,
  size: "L",
  stage_id: 2,  // Sewing
  finished_qty: 45,
  damage_qty: 2
}

Result:
Sewing (L):
- Assigned: 50
- Pending: 3
- Finished: 45
- Damage: 2
- Available to Transfer: 45
```

### Step 6: Rework from Sewing to Cutting
```
POST /api/transactions/rework
{
  batch_id: 1,
  size: "L",
  stage_id: 2,           // From Sewing
  rework_to_stage_id: 1, // To Cutting
  rework_qty: 10,
  cause_stage_id: 1,
  remarks: "Wrong cuts"
}

Result:
Sewing (L):
- Finished: 45
- Reworked: 10
- Available: 35

Cutting (L):
- Assigned: 80 + 10 = 90
```

---

## Stage Summary Display

Each stage now shows PER SIZE:
- **Assigned**: Total items received
- **Pending**: Not yet completed
- **Finished**: Completed but still at stage
- **Damage**: Damaged items
- **Available to Transfer**: Finished - Transferred - Reworked
- **Transferred**: Sent to next stage
- **Reworked**: Sent back to earlier stage

---

## API Changes

### Old Endpoints (Removed):
- ❌ POST /api/movements/forward
- ❌ POST /api/movements/rework

### New Endpoints:
- ✅ POST /api/transactions/assign
- ✅ POST /api/transactions/complete
- ✅ POST /api/transactions/transfer
- ✅ POST /api/transactions/rework
- ✅ GET /api/batches/:id/summary (updated calculation)

---

## Benefits

✅ **More Control**: Finish items without forcing immediate transfer
✅ **Realistic**: Matches how production actually works
✅ **Better Tracking**: See exactly what's finished vs what's moved
✅ **Flexible**: Transfer items in batches when ready
✅ **Quality Gates**: Can hold finished items for inspection before transfer

---

## Next Steps

1. Update frontend UI to support new workflow
2. Add "Complete" button/form 
3. Add "Transfer" button/form
4. Update BatchDetail to show new quantities
5. Test the complete flow

---

**This is a major improvement that gives you much better control over your production tracking!**
