# Testing Scenarios

## Scenario 1: Basic Forward Flow

### Objective
Test a complete forward flow through all stages

### Steps
1. Create a batch: BATCH-TEST-001, T-Shirt, Blue, L, 100 qty
2. Add forward movement to Cutting:
   - From: None
   - To: Cutting
   - Assign: 100, Good: 95, Damage: 5
3. Add forward movement to Sewing:
   - From: Cutting
   - To: Sewing
   - Assign: 95, Good: 90, Damage: 2
4. Add forward movement to Button:
   - From: Sewing
   - To: Button
   - Assign: 90, Good: 88, Damage: 1
5. Add forward movement to Iron:
   - From: Button
   - To: Iron
   - Assign: 88, Good: 85, Damage: 1
6. Add forward movement to Finish:
   - From: Iron
   - To: Finish
   - Assign: 85, Good: 85, Damage: 0

### Expected Result
- Cutting: Assign=100, Good=95, Damage=5, Pending=0
- Sewing: Assign=95, Good=90, Damage=2, Pending=3
- Button: Assign=90, Good=88, Damage=1, Pending=1
- Iron: Assign=88, Good=85, Damage=1, Pending=2
- Finish: Assign=85, Good=85, Damage=0, Pending=0

---

## Scenario 2: Rework from Iron to Button

### Objective
Test backward rework movement

### Prerequisites
- Complete Scenario 1 up to Iron stage

### Steps
1. Create rework movement:
   - From: Iron (4)
   - To: Button (3)
   - Rework Qty: 10
   - Cause: Button (3)
   - Remarks: "Buttons coming loose"

### Expected Result
- Iron: Good qty reduced by 10
- Button: Assign qty increased by 10
- Movement history shows REWORK entry

---

## Scenario 3: Rework from Sewing to Cutting

### Objective
Test rework to any earlier stage

### Steps
1. Create rework movement:
   - From: Sewing (2)
   - To: Cutting (1)
   - Rework Qty: 5
   - Cause: Cutting (1)
   - Remarks: "Wrong fabric cuts"

### Expected Result
- Sewing: Available qty reduced by 5
- Cutting: Assign qty increased by 5

---

## Scenario 4: Invalid Forward Movement

### Objective
Test validation: Cannot skip stages

### Steps
1. Try to create forward movement:
   - From: Cutting (1)
   - To: Button (3)  ← Should fail!

### Expected Result
- Error: "Forward movement must follow sequence order"

---

## Scenario 5: Invalid Rework Movement

### Objective
Test validation: Cannot rework forward

### Steps
1. Try to create rework movement:
   - From: Sewing (2)
   - To: Button (3)  ← Should fail!

### Expected Result
- Error: "Rework can only go to stages with lower sequence numbers"

---

## Scenario 6: Insufficient Quantity

### Objective
Test validation: Cannot rework more than available

### Prerequisites
- Stage has 10 available units

### Steps
1. Try to rework 15 units (more than available)

### Expected Result
- Error: "Insufficient quantity available. Available: 10, Requested: 15"

---

## Scenario 7: Complex Rework Chain

### Objective
Test multiple rework movements

### Steps
1. Forward to Iron: Assign=100, Good=95, Damage=5
2. Rework Iron → Button: 10 units
3. Forward Button → Iron: Assign=10, Good=8, Damage=2
4. Rework Iron → Sewing: 5 units
5. Forward Sewing → Button: Assign=5, Good=5, Damage=0

### Expected Result
- All quantities should balance correctly
- Movement history shows complete chain

---

## Scenario 8: Batch Summary Accuracy

### Objective
Verify summary calculations are correct

### Steps
1. Create batch with initial_qty = 100
2. Add various forward and rework movements
3. Check batch summary

### Verification Points
- Sum of all Assign should trace back to initial_qty
- Pending = Assign - Good - Damage - Rework (for each stage)
- No negative quantities
- Movement history matches summary

---

## API Testing with cURL

### Create Batch
```bash
curl -X POST http://localhost:5000/api/batches \
  -H "Content-Type: application/json" \
  -d '{
    "batch_no": "TEST-001",
    "style": "T-Shirt",
    "color": "Red",
    "size": "M",
    "initial_qty": 50
  }'
```

### Forward Movement
```bash
curl -X POST http://localhost:5000/api/movements/forward \
  -H "Content-Type: application/json" \
  -d '{
    "batch_id": 1,
    "from_stage_id": null,
    "to_stage_id": 1,
    "assign_qty": 50,
    "good_qty": 48,
    "damage_qty": 2,
    "remarks": "First cutting"
  }'
```

### Rework Movement
```bash
curl -X POST http://localhost:5000/api/movements/rework \
  -H "Content-Type: application/json" \
  -d '{
    "batch_id": 1,
    "from_stage_id": 2,
    "to_stage_id": 1,
    "rework_qty": 5,
    "cause_stage_id": 1,
    "remarks": "Cutting error detected"
  }'
```

### Get Batch Summary
```bash
curl http://localhost:5000/api/batches/1/summary
```

---

## Acceptance Criteria Checklist

✅ Admin can create batches
✅ Admin can enter forward stage numbers (sequential)
✅ Admin can create rework from ANY stage to ANY lower stage
✅ System updates stage summaries accordingly
✅ Movement history shows all movements
✅ Pending quantity auto-calculated correctly
✅ Forward movements must be sequential
✅ Rework movements can go to any earlier stage
✅ Quantities are validated
✅ Error messages are clear and helpful
