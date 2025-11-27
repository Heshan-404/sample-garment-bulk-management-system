# ✅ REWORK → NORMAL FLOW CONVERSION - HOW IT WORKS

## 🎯 Your Requirement (CORRECTED)

Transfer rework finished items from **Rework Available** to **Normal Flow (Assigned + Pending)**

---

## 📊 Example Flow

### Initial State:
```
Cutting:
  Normal Flow:
    - Assigned: 0
    - Pending: 0
    - Finished: 0
  
  Rework Flow:
    - Rework Received: 10
    - Rework Pending: 10
    - Rework Finished: 0
    - Rework Available: 0
```

### Step 1: Complete Rework at Cutting
```
Complete Rework: 8 finished, 2 damage

Result:
Cutting:
  Rework Pending: 0 (10 - 8 - 2)
  Rework Finished: 8
  Rework Damage: 2
  Rework Available: 8
```

### Step 2A: Transfer WITH Convert to Normal Flow ✅
```
Transfer Rework: 8 items from Cutting → Sewing
☑️ Convert to Normal Flow: CHECKED

Backend creates 2 transactions:
1. REWORK_TRANSFER (stage_id=Cutting, convert_to_normal_flow=TRUE)
   - Deducts from Cutting's rework_finished_qty
   
2. ASSIGN (stage_id=Sewing)
   - Adds to Sewing's normal assigned/pending

Result:
Cutting:
  Rework Finished: 0 (8 - 8)
  Rework Available: 0
  Rework Transferred: 8

Sewing:
  Normal Assigned: 8 ← Added here!
  Normal Pending: 8 ← Added here!
  (NOT in rework flow!)
```

### Step 2B: Transfer WITHOUT Convert (stays in rework)
```
Transfer Rework: 8 items from Cutting → Sewing
☐ Convert to Normal Flow: UNCHECKED

Backend creates 1 transaction:
1. REWORK_TRANSFER (stage_id=Cutting, convert_to_normal_flow=FALSE)

Result:
Cutting:
  Rework Finished: 0
  Rework Transferred: 8

Sewing:
  Rework Received: 8 ← Stays in rework!
  Rework Pending: 8
```

---

## 🔧 Backend Logic (FIXED)

### When convert_to_normal_flow = TRUE:

**Transaction 1: REWORK_TRANSFER**
```sql
INSERT INTO stage_transactions 
(batch_id, size, transaction_type, stage_id, rework_transfer_qty, 
 rework_transfer_to_stage_id, convert_to_normal_flow)
VALUES (1, 'L', 'REWORK_TRANSFER', 1, 8, 2, TRUE)
```
- Deducts from Cutting (stage 1) rework_finished
- Records the transfer

**Transaction 2: ASSIGN**
```sql
INSERT INTO stage_transactions 
(batch_id, size, transaction_type, stage_id, assign_qty)
VALUES (1, 'L', 'ASSIGN', 2, 8)
```
- Adds to Sewing (stage 2) normal assigned
- These items join normal production queue!

### Summary Calculation (FIXED):

**Sewing Normal Assigned:**
```sql
-- Counts BOTH direct assigns AND converted rework
SELECT SUM(assign_qty) 
FROM stage_transactions 
WHERE stage_id = 2 AND transaction_type = 'ASSIGN'
-- Returns: 8 (from rework conversion)
```

**Sewing Rework Received:**
```sql
-- EXCLUDES converted transfers
SELECT SUM(rework_transfer_qty) 
FROM stage_transactions 
WHERE rework_transfer_to_stage_id = 2 
AND transaction_type = 'REWORK_TRANSFER'
AND (convert_to_normal_flow = FALSE OR convert_to_normal_flow IS NULL)
-- Returns: 0 (converted ones excluded!)
```

---

## ✅ CORRECT BEHAVIOR

When you check "Convert to Normal Flow":
- ✅ Deducts from source stage rework_finished
- ✅ Adds to target stage NORMAL assigned/pending
- ✅ Does NOT add to target stage rework flow
- ✅ Items join regular production at target stage

This is exactly what you wanted! 🎉

---

## 🧪 Test Instructions

1. Create batch with size L, initial 100
2. Assign 100 to Cutting
3. Complete at Cutting: 70 finished, 30 damage
4. Send 10 damage to rework: Cutting (from damage, cause: Cutting)
5. At Cutting: Complete Rework: 8 finished, 2 damage
6. Transfer Rework: 8 from Cutting → Sewing, ☑️ Convert to Normal

**Expected Result:**
- Cutting: Rework Available = 0
- Sewing: Normal Assigned = 8, Normal Pending = 8
- Sewing: Rework Received = 0 (not in rework!)

**You can now complete those 8 items at Sewing as normal items!**
