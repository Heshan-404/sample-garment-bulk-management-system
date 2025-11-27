# NEW REQUIREMENTS - Rework Tracking System

## Problem Summary

### 1. Initial Quantities
- ❌ OLD: initial_qty shows in every stage summary
- ✅ NEW: initial_qty only in batch_sizes, stages start at 0

### 2. Rework Flow (Complex!)

**Scenario:** Button stage finds 10 items damaged due to Cutting errors

```
Current State:
Button: 200 finished items

Action:
Send 10 from Button → Cutting (rework)
Cause: Cutting

Result Should Be:
Button:
  - Finished: 190 (200 - 10)
  - Reworked Out: 10

Cutting:
  - Rework Pending: 10 ← NEW FIELD!
  - (Not mixed with regular pending)

After Completing Reworks in Cutting:
Cutting:
  - Rework Pending: 0
  - Rework Finished: 10 ← NEW FIELD!
  - (Separate from regular finished)

Transfer Reworked Items:
Can go to ANY stage (not just next):
  - Option 1: Direct to Iron (skip stages)
  - Option 2: Through normal flow (Cutting → Sewing → Button → Iron)
```

## New Database Schema Needed

### Add to `stage_transactions`:
```sql
-- New transaction type
is_rework_completion BOOLEAN DEFAULT FALSE

-- Or add new transaction types:
-- 'REWORK_COMPLETION' 
-- 'REWORK_TRANSFER' (can go to any stage)
```

## New Summary Fields

Per stage per size:
- `assigned_qty` - Regular assignments
- `pending_qty` - Regular pending
- `finished_qty` - Regular finished
- `damage_qty` - Damaged items
- `transferred_qty` - Sent to next stage
- **`rework_received_qty`** - Rework items received ← NEW
- **`rework_pending_qty`** - Rework not yet completed ← NEW  
- **`rework_finished_qty`** - Reworked items completed ← NEW
- **`rework_transferred_qty`** - Reworked items sent out ← NEW

## API Changes Needed

### New Endpoints:
```
POST /api/transactions/complete-rework
{
  batch_id,
  size,
  stage_id,
  rework_finished_qty,
  rework_damage_qty  // Some reworks might still be damaged
}

POST /api/transactions/transfer-rework
{
  batch_id,
  size,
  stage_id,
  to_stage_id,  // Can be ANY stage!
  rework_transfer_qty
}
```

## Implementation Steps

1. ✅ Remove initial_qty from stage summaries
2. ✅ Add rework tracking fields
3. ✅ Modify REWORK transaction to track received items
4. ✅ Add REWORK_COMPLETION transaction
5. ✅ Add REWORK_TRANSFER transaction (any stage)
6. ✅ Update frontend to show separate rework columns
7. ✅ Update frontend forms for rework completion/transfer

This is a MAJOR change - essentially a separate production flow for rework items!
