# NEW FEATURE REQUIREMENTS

## 1. Rework from Damage Qty ✨

**Current:** Can only send "finished" items to rework  
**New:** Allow sending "damaged" items to rework

**Example:**
```
Sewing has:
- Finished: 10
- Damage: 9

Action: Send 5 damaged items to Cutting for rework
Result:
Sewing:
  - Finished: 10
  - Damage: 4 (9 - 5)
  
Cutting:
  - Rework Received: 5
```

**Implementation:**
- Add `rework_from_damage` flag to REWORK transaction
- Update Rework.jsx to show option: "From Finished" or "From Damage"

---

## 2. Rework Transfer → Normal Flow 🔄

**Current:** Rework items can only go to rework flow  
**New:** Option to convert rework items back to normal flow

**Example:**
```
Cutting has:
- Rework Finished: 10

Option A: Transfer to Rework Flow (current)
  → Sewing Rework Received: 10

Option B: Transfer to Normal Flow (NEW!)
  → Sewing Assigned: 10
  → Sewing Pending: 10
```

**Implementation:**
- Add checkbox: "Convert to Normal Flow"
- If checked: create ASSIGN transaction instead of rework flow
- Update TransferRework.jsx with checkbox
- Update backend to handle conversion

---

## 3. Rollback Last Transaction ↩️

**Current:** No way to undo transactions  
**New:** Allow rollback of most recent transaction only

**UI:**
```
Transaction History
┌─────────────────────────────────────────┐
│ COMPLETION | L | Sewing | ... | 11:03 PM | [🔙 Rollback] ← Only on latest
│ TRANSFER   | L | Cutting| ... | 11:02 PM |
│ ASSIGN     | L | Cutting| ... | 11:01 PM |
└─────────────────────────────────────────┘
```

**Implementation:**
- `DELETE /api/transactions/:id/rollback`
- Validates it's the latest transaction
- Reverses the transaction data
- Show "Rollback" button only on first row

---

## 4. Show Max Available in Labels 📊

**Current:**
```
Finished Quantity *
[____]
```

**New:**
```
Finished Quantity * (Available: 10)
[____] max="10"
```

**Implementation:**
- Fetch available quantities via API
- Display in labels
- Set max attribute on inputs
- Real-time validation

---

## Database Changes Needed

### stage_transactions table:
```sql
ALTER TABLE stage_transactions 
ADD COLUMN rework_from_damage BOOLEAN DEFAULT FALSE;
```

### New endpoint:
```
DELETE /api/transactions/:id/rollback
- Validates transaction is most recent
- Deletes the transaction
- Returns success
```

---

**Priority Order:**
1. Show max available (easiest, high impact)
2. Rollback transaction (medium complexity)
3. Rework from damage (low complexity)
4. Rework → Normal flow (medium complexity)
