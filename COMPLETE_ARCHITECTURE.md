# 🏭 GARMENT PRODUCTION TRACKING SYSTEM - COMPLETE ARCHITECTURE

## 📋 TABLE OF CONTENTS
1. System Overview
2. Core Concepts & Business Logic
3. Database Schema
4. API Architecture
5. Frontend Architecture
6. Data Flow & Calculations
7. Key Features
8. Migration Guide

---

## 1️⃣ SYSTEM OVERVIEW

### Purpose
A production tracking system for garment manufacturing that tracks items through multiple production stages with support for:
- Multi-size batches
- Dual-flow tracking (Normal Production + Rework)
- Flexible rework handling
- Transaction rollback
- Real-time quantity calculations

### Tech Stack
**Backend:**
- Node.js + Express
- PostgreSQL
- REST API

**Frontend:**
- React + Vite
- Axios for API calls
- CSS Variables for theming

---

## 2️⃣ CORE CONCEPTS & BUSINESS LOGIC

### A. Production Stages (Sequential)
```
1. Cutting (Seq: 1) - Entry point, only stage that receives initial items
2. Sewing (Seq: 2)
3. Button (Seq: 3)
4. Iron (Seq: 4)
5. Finish (Seq: 5)
```

**Rule:** Items must flow sequentially through normal production (Cutting → Sewing → Button → Iron → Finish)

### B. Dual-Flow System
The system maintains TWO separate production flows:

**1. Normal Production Flow:**
- Assigned → Pending → Finished → Transferred → Next Stage
- Sequential only (must go to next stage)
- Starts at Cutting with ASSIGN transaction

**2. Rework Flow:**
- Items sent back for rework due to defects
- Rework Received → Rework Pending → Rework Finished → Rework Transferred
- Can be transferred to ANY stage (flexible)
- Can be converted back to Normal Flow

### C. Item Lifecycle States

**Normal Flow States:**
```
ASSIGNED:    Items assigned to a stage (fresh or transferred in)
PENDING:     Items waiting to be worked on (Assigned - Completed)
FINISHED:    Successfully completed items (available to transfer)
DAMAGE:      Defective items (can be sent to rework)
TRANSFERRED: Items moved to next stage
SENT_TO_REWORK: Items sent back for rework
```

**Rework Flow States:**
```
REWORK_RECEIVED:   Items received for rework
REWORK_PENDING:    Rework items waiting to be fixed
REWORK_FINISHED:   Successfully reworked items
REWORK_DAMAGE:     Items that couldn't be fixed
REWORK_TRANSFERRED: Rework items moved to another stage
```

### D. Transaction Types

```javascript
ASSIGN              // Add items to a stage (Cutting only for initial)
COMPLETION          // Complete normal items: finished + damage
TRANSFER            // Move finished items to next sequential stage
REWORK              // Send finished OR damaged items back for rework
REWORK_COMPLETION   // Complete rework items: finished + damage
REWORK_TRANSFER     // Move rework finished (can go to ANY stage OR convert to normal)
```

### E. Key Business Rules

1. **Initial Assignment:** Only Cutting stage can receive initial item assignments
2. **Sequential Transfers:** Normal flow transfers must go to next sequential stage
3. **Flexible Rework:** Rework items can be transferred to ANY stage
4. **Rework Sources:** Can send EITHER finished OR damaged items to rework
5. **Rework Conversion:** Rework items can be converted back to normal production flow
6. **No Overcommit:** Cannot complete/transfer more than available quantity
7. **Backward Rework:** Rework must go to an earlier stage (lower sequence number)
8. **Rollback Latest Only:** Can only rollback the most recent transaction

---

## 3️⃣ DATABASE SCHEMA

### Table: batches
```sql
CREATE TABLE batches (
    id SERIAL PRIMARY KEY,
    batch_no VARCHAR(100) UNIQUE NOT NULL,
    style VARCHAR(100) NOT NULL,
    color VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### Table: batch_sizes
```sql
CREATE TABLE batch_sizes (
    id SERIAL PRIMARY KEY,
    batch_id INTEGER REFERENCES batches(id) ON DELETE CASCADE,
    size VARCHAR(20) NOT NULL,
    initial_qty INTEGER NOT NULL,  -- ONLY place initial_qty exists!
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(batch_id, size)
);
```

**Important:** `initial_qty` is ONLY in `batch_sizes`, NOT in stage calculations!

### Table: stages
```sql
CREATE TABLE stages (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL,
    sequence INTEGER UNIQUE NOT NULL  -- Defines order: 1=Cutting, 2=Sewing, etc.
);
```

### Table: stage_transactions ⭐ (Core Table)
```sql
CREATE TABLE stage_transactions (
    id SERIAL PRIMARY KEY,
    batch_id INTEGER REFERENCES batches(id) ON DELETE CASCADE,
    size VARCHAR(20) NOT NULL,
    transaction_type VARCHAR(30) NOT NULL CHECK (transaction_type IN (
        'ASSIGN', 
        'COMPLETION', 
        'TRANSFER', 
        'REWORK', 
        'REWORK_COMPLETION',
        'REWORK_TRANSFER'
    )),
    stage_id INTEGER REFERENCES stages(id),  -- Current/source stage
    
    -- ASSIGN fields
    assign_qty INTEGER,
    
    -- COMPLETION fields (Normal)
    finished_qty INTEGER,
    damage_qty INTEGER,
    
    -- TRANSFER fields (Normal)
    transfer_qty INTEGER,
    to_stage_id INTEGER REFERENCES stages(id),  -- Target stage for normal transfer
    
    -- REWORK fields (Sending to rework)
    rework_qty INTEGER,
    rework_to_stage_id INTEGER REFERENCES stages(id),  -- Target stage for rework
    cause_stage_id INTEGER REFERENCES stages(id),  -- Which stage caused defect
    rework_from_damage BOOLEAN DEFAULT FALSE,  -- ✨ From finished or damage?
    
    -- REWORK_COMPLETION fields
    rework_finished_qty INTEGER,
    rework_damage_qty INTEGER,
    
    -- REWORK_TRANSFER fields
    rework_transfer_qty INTEGER,
    rework_transfer_to_stage_id INTEGER REFERENCES stages(id),
    convert_to_normal_flow BOOLEAN DEFAULT FALSE,  -- ✨ Convert back to normal?
    
    remarks TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

---

## 4️⃣ API ARCHITECTURE

### REST Endpoints

#### Batches
```
GET    /api/batches              # List all batches
POST   /api/batches              # Create new batch
GET    /api/batches/:id          # Get batch info
GET    /api/batches/:id/summary  # Get complete summary with calculations
```

#### Transactions
```
POST   /api/transactions/assign              # Assign items to Cutting
POST   /api/transactions/complete            # Complete normal items
POST   /api/transactions/transfer            # Transfer to next stage
POST   /api/transactions/rework              # Send to rework
POST   /api/transactions/complete-rework     # Complete rework items
POST   /api/transactions/transfer-rework     # Transfer rework items
GET    /api/transactions/available/:batch/:size/:stage  # Get available quantities
DELETE /api/transactions/:id/rollback        # Rollback latest transaction
```

#### Stages
```
GET    /api/stages               # List all stages
```

### Key API Response: Batch Summary

```javascript
{
    batch: {
        id: 1,
        batch_no: "BATCH-001",
        style: "T-Shirt",
        color: "Blue",
        sizes: [
            { size: "S", initial_qty: 100 },
            { size: "M", initial_qty: 200 },
            { size: "L", initial_qty: 150 }
        ]
    },
    stage_summaries: [
        {
            stage_id: 1,
            stage_name: "Cutting",
            stage_sequence: 1,
            sizes: [
                {
                    size: "L",
                    
                    // NORMAL FLOW METRICS
                    assigned_qty: 150,           // Direct assigns + transfers IN
                    pending_qty: 50,             // Assigned - Completed
                    finished_qty: 100,           // Completed successfully
                    damage_qty: 0,               // Defective items
                    available_to_transfer: 60,   // Finished - Transferred - Sent to Rework
                    transferred_qty: 40,         // Already sent to next stage
                    sent_to_rework_qty: 0,       // Sent for rework
                    
                    // REWORK FLOW METRICS (Separate!)
                    rework_received_qty: 10,     // Received for rework
                    rework_pending_qty: 10,      // Rework - Completed
                    rework_finished_qty: 0,      // Successfully reworked
                    rework_damage_qty: 0,        // Couldn't fix
                    rework_available_to_transfer: 0,  // Rework Finished - Transferred
                    rework_transferred_qty: 0    // Already moved
                }
            ]
        }
    ],
    transaction_history: [
        {
            id: 101,
            transaction_type: "TRANSFER",
            size: "L",
            stage_name: "Cutting",
            to_stage_name: "Sewing",
            transfer_qty: 40,
            created_at: "2025-11-25T23:03:19Z"
        }
    ]
}
```

---

## 5️⃣ FRONTEND ARCHITECTURE

### Page Structure

```
/batches                  # List all batches
/batch/create            # Create new batch
/batch/:id               # Batch detail with tabbed stage summaries
/batch/:id/assign        # Assign to Cutting (only)
/batch/:id/complete      # Complete normal items
/batch/:id/transfer      # Transfer to next stage
/batch/:id/rework        # Send to rework
/batch/:id/complete-rework        # Complete rework
/batch/:id/transfer-rework        # Transfer rework
```

### Key Components

**BatchDetail.jsx** - Main dashboard
```javascript
// State Structure
const [activeStageTab, setActiveStageTab] = useState(0);  // Which stage tab
const [activeFlowTab, setActiveFlowTab] = useState('normal');  // Normal or Rework

// Tab Structure
Main Tabs: Cutting | Sewing | Button | Iron | Finish
  Sub-tabs: 📦 Normal Flow | 🔄 Rework Flow
  
// Transaction History with Rollback
- Shows all transactions newest-first
- Rollback button ONLY on first row (most recent)
```

**Rework.jsx** - Send items to rework
```javascript
// Key Feature: Radio buttons
○ From Finished Items (good quality)
● From Damaged Items  // ✨ NEW FEATURE

// Backend receives
{ 
    rework_qty: 10,
    rework_from_damage: true  // or false
}
```

**TransferRework.jsx** - Transfer reworked items
```javascript
// Key Feature: Conversion checkbox
☑ Convert to Normal Production Flow  // ✨ NEW FEATURE

// Two behaviors:
if (convert_to_normal_flow) {
    // Creates REWORK_TRANSFER + ASSIGN
    // Items go to NORMAL assigned/pending at target stage
} else {
    // Creates only REWORK_TRANSFER
    // Items go to REWORK received/pending at target stage
}
```

---

## 6️⃣ DATA FLOW & CALCULATIONS

### Quantity Calculation Logic

#### Normal Flow - Assigned Quantity
```sql
SELECT 
    COALESCE(SUM(assign_qty), 0) +                    -- Direct assigns
    COALESCE(SUM(transfer_qty WHERE to_stage_id = X), 0)  -- Transfers IN
FROM stage_transactions
WHERE batch_id = ? AND size = ? AND stage_id = X
```

#### Normal Flow - Pending Quantity
```
Pending = Assigned - (Finished + Damage)
```

#### Normal Flow - Available to Transfer
```
Available = Finished - Transferred - Sent_to_Rework
```

#### Rework Flow - Received Quantity
```sql
SELECT 
    COALESCE(SUM(rework_qty WHERE rework_to_stage_id = X), 0) +  -- Sent here
    COALESCE(SUM(rework_transfer_qty 
        WHERE rework_transfer_to_stage_id = X 
        AND convert_to_normal_flow = FALSE), 0)  -- ✨ Exclude converted!
FROM stage_transactions
```

#### Rework Flow - Available to Transfer
```
Available = Rework_Finished - Rework_Transferred
```

### Example Flow Walkthrough

```
1. CREATE BATCH
   - BATCH-001, Style: T-Shirt, Size L: 100 units
   
2. ASSIGN (to Cutting)
   Transaction: ASSIGN, stage_id=1, assign_qty=100
   Result: Cutting → Assigned: 100, Pending: 100

3. COMPLETE (at Cutting)
   Transaction: COMPLETION, stage_id=1, finished_qty=70, damage_qty=30
   Result: Cutting → Pending: 0, Finished: 70, Damage: 30

4. SEND TO REWORK (from Damage)
   Transaction: REWORK, stage_id=1, rework_qty=10, 
                rework_to_stage_id=1, rework_from_damage=TRUE
   Result: Cutting → Damage: 30 (still shows 30)
           Cutting → Rework Received: 10, Rework Pending: 10

5. TRANSFER (Normal Flow)
   Transaction: TRANSFER, stage_id=1, to_stage_id=2, transfer_qty=40
   Result: Cutting → Transferred: 40
           Sewing → Assigned: 40, Pending: 40

6. COMPLETE REWORK (at Cutting)
   Transaction: REWORK_COMPLETION, stage_id=1, 
                rework_finished_qty=8, rework_damage_qty=2
   Result: Cutting → Rework Pending: 0, Rework Finished: 8

7. TRANSFER REWORK + CONVERT (to Normal Flow)
   Transaction: REWORK_TRANSFER, stage_id=1, rework_transfer_qty=8,
                rework_transfer_to_stage_id=2, convert_to_normal_flow=TRUE
   
   Backend creates TWO transactions:
   a) REWORK_TRANSFER (records the move)
   b) ASSIGN (adds to normal flow at Sewing)
   
   Result: Cutting → Rework Finished: 0
           Sewing → Assigned: 48 (40 + 8), Pending: 48
           Sewing → Rework Received: 0 (converted, not in rework!)
```

---

## 7️⃣ KEY FEATURES

### Feature 1: Rework from Damage ✨
**Problem:** Could only send finished items to rework
**Solution:** Radio buttons to choose from Finished OR Damage

**Backend Logic:**
```javascript
if (rework_from_damage) {
    // Check damage availability
    availableQty = Total_Damage - Damage_Already_Used_For_Rework
} else {
    // Check finished availability
    availableQty = Finished - Transferred - Sent_to_Rework
}
```

### Feature 2: Rework → Normal Flow Conversion ✨
**Problem:** Reworked items stayed in rework flow forever
**Solution:** Checkbox to convert back to normal production

**Backend Logic:**
```javascript
if (convert_to_normal_flow) {
    // Create REWORK_TRANSFER transaction
    INSERT INTO stage_transactions 
    (type='REWORK_TRANSFER', convert_to_normal_flow=TRUE)
    
    // Create ASSIGN transaction at target stage
    INSERT INTO stage_transactions 
    (type='ASSIGN', stage_id=target_stage, assign_qty=qty)
    
    // Items now in NORMAL flow at target stage!
} else {
    // Normal rework transfer (stays in rework flow)
    INSERT INTO stage_transactions 
    (type='REWORK_TRANSFER', convert_to_normal_flow=FALSE)
}
```

### Feature 3: Show Max Available ✨
**Problem:** Users had to guess how many items available
**Solution:** Fetch and display max in form labels

**Frontend:**
```javascript
useEffect(() => {
    if (size && stage_id) {
        fetchAvailable();
    }
}, [size, stage_id]);

// Display in label
<label>
    Quantity * (Available: {available})
</label>
<input max={available} />
```

### Feature 4: Transaction Rollback ✨
**Problem:** No way to undo mistakes
**Solution:** Delete most recent transaction only

**Backend:**
```javascript
// Verify it's the latest
SELECT id FROM stage_transactions 
ORDER BY created_at DESC, id DESC LIMIT 1

// Delete if matches
DELETE FROM stage_transactions WHERE id = ?
```

**Frontend:**
- Custom confirmation modal (not browser alert)
- Shows only on first row of transaction history
- Success/error states with nice UI

### Feature 5: Assign Only to Cutting ✨
**Problem:** Could assign to any stage
**Solution:** Filter dropdown to show only Cutting

```javascript
{stages.filter(stage => stage.sequence === 1).map((stage) => (
    <option value={stage.id}>{stage.name}</option>
))}
```

---

## 8️⃣ MIGRATION GUIDE

### To Migrate This System:

#### Step 1: Database Setup
1. Create all 4 tables: batches, batch_sizes, stages, stage_transactions
2. Insert 5 stages with sequences 1-5
3. Add indexes on foreign keys

#### Step 2: Backend API
1. Create REST endpoints for batches, transactions, stages
2. Implement calculation logic for batch summary
3. Handle all 6 transaction types
4. Add validation for business rules

#### Step 3: Frontend Pages
1. Create batch list and detail pages
2. Implement tabbed interface (Stage tabs → Flow sub-tabs)
3. Create all 6 transaction forms
4. Add available quantity fetching

#### Step 4: Key Implementation Points
- **Dual-flow calculations:** Separate Normal and Rework metrics
- **Conversion logic:** Handle convert_to_normal_flow creating 2 transactions
- **Summary endpoint:** Complex SQL with proper filtering
- **Rollback:** Validate latest transaction only

#### Step 5: Business Rules Enforcement
- Assign only to Cutting (sequence = 1)
- Normal transfers must be sequential (to_seq = from_seq + 1)
- Rework must go backward (to_seq < from_seq)
- Rework transfers can go anywhere
- No quantity overcommits

---

## 🎯 PROMPT FOR MIGRATION

Use this prompt to recreate the system:

```
Create a garment production tracking system with:

1. Multi-stage sequential production (Cutting → Sewing → Button → Iron → Finish)
2. Dual-flow tracking: Normal Production + Rework Flow (completely separate)
3. Multi-size batch support
4. 6 transaction types: ASSIGN, COMPLETION, TRANSFER, REWORK, REWORK_COMPLETION, REWORK_TRANSFER

Key Features:
- Initial assignment only to Cutting stage
- Normal transfers must be sequential
- Rework can be sent from finished OR damaged items
- Rework can be transferred to ANY stage
- Rework can be converted back to normal production flow
- Transaction rollback (latest only)
- Real-time quantity calculations
- Tabbed interface showing Normal Flow and Rework Flow separately

Database: 4 tables (batches, batch_sizes, stages, stage_transactions)
Backend: Node.js + Express + PostgreSQL with REST API
Frontend: React with tabbed interface per stage

Implement all business rules, validations, and dual-flow calculations as specified.
```

---

**Created:** 2025-11-26  
**Version:** 1.0  
**Status:** Production Ready ✅
