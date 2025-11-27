# 🚀 MIGRATION PROMPT: Advanced Garment Tracking Features

## CONTEXT
You have an existing garment production system with Prisma ORM (PostgreSQL). Your current system tracks:
- Bulks (batches) with multi-size support (XS-XXXL)
- Centers (CUTTING, SEWING, BUTTON, IRON_PACKING, WASHING, etc.)
- Flow records for tracking item movements
- Good and damage quantities

## OBJECTIVE
Integrate an advanced dual-flow tracking system that adds:
1. **Separate Rework Flow** - Track rework items independently from normal production
2. **Flexible Rework Handling** - Send finished OR damaged items to rework
3. **Rework-to-Normal Conversion** - Convert reworked items back to normal production
4. **Transaction Rollback** - Undo the most recent transaction
5. **Enhanced Calculations** - Real-time availability tracking

---

## STEP 1: DATABASE SCHEMA UPDATES

### A. Extend BulkFlowRecordType Enum
```prisma
enum BulkFlowRecordType {
  ASSIGN           // Existing
  RETURN           // Existing
  ADD_STOCK        // Existing
  TRANSFER         // Existing
  
  // ADD THESE NEW TYPES:
  COMPLETION       // Complete items at stage (finished + damage)
  REWORK           // Send items to rework
  REWORK_COMPLETION   // Complete rework items
  REWORK_TRANSFER     // Transfer rework items (can go anywhere!)
}
```

### B. Add New Fields to BulkFlowRecords
```prisma
model BulkFlowRecords {
  id                           Int                @id @default(autoincrement())
  flowId                       Int
  excelId                      Int
  date                         DateTime
  type                         BulkFlowRecordType
  incomingOrOutcomingStageName String?            @db.VarChar(30)
  note                         String?            @db.VarChar(255)
  
  // ADD THESE NEW FIELDS:
  
  // For COMPLETION transactions
  finishedQty                  Json?              // {xs: 10, s: 20, m: 15, ...}
  damageQty                    Json?              // {xs: 2, s: 1, m: 0, ...}
  
  // For TRANSFER transactions  
  transferQty                  Json?              // Quantities transferred
  toStageId                    Int?               // Target stage (must be sequential)
  toStage                      String?            // Stage name
  
  // For REWORK transactions
  reworkQty                    Json?              // Quantities sent to rework
  reworkToStageId              Int?               // Target stage for rework
  reworkToStageName            String?
  causeStageId                 Int?               // Which stage caused the defect
  causeStageName               String?
  reworkFromDamage             Boolean            @default(false)  // ✨ From damage or finished?
  
  // For REWORK_COMPLETION transactions
  reworkFinishedQty            Json?              // Successfully reworked
  reworkDamageQty              Json?              // Couldn't fix
  
  // For REWORK_TRANSFER transactions
  reworkTransferQty            Json?              // Rework items being moved
  reworkTransferToStageId      Int?               // Can go to ANY stage!
  reworkTransferToStageName    String?
  convertToNormalFlow          Boolean            @default(false)  // ✨ Convert back to normal?
  
  createdAt                    DateTime           @default(now())
  updatedAt                    DateTime           @updatedAt

  flow                     Flows                      @relation("FlowsToBulkFlowRecords", fields: [flowId], references: [id])
  
  // Remove these relations (we're using Json instead):
  // bulkFlowRecordQtys       BulkFlowRecordQtys[]
  // bulkFlowRecordDamageQtys BulkFlowRecordDamageQtys[]
}
```

### C. Optional: Remove Old Qty Tables
```prisma
// REMOVE these models (we're using Json fields instead):
// model BulkFlowRecordQtys { ... }
// model BulkFlowRecordDamageQtys { ... }
```

### D. Add Stage Sequence Field to WorkCenterType
```prisma
model WorkCenterType {
  id       Int     @id @default(autoincrement())
  centerId Int
  center   Centers @relation("CenterToWorkCenterTypes", fields: [centerId], references: [id])

  centerType CenterType
  sequence   Int?            // ✨ ADD THIS: Order of stages (1=CUTTING, 2=SEWING, etc.)
  status     CenterStatusType @default(ACTIVE)
  createdAt  DateTime         @default(now())
  updatedAt  DateTime         @updatedAt
}
```

---

## STEP 2: SEED STAGE SEQUENCES

Run this migration to set stage sequences:

```typescript
// prisma/seed.ts or in your migration
await prisma.$transaction([
  prisma.workCenterType.updateMany({
    where: { centerType: 'CUTTING' },
    data: { sequence: 1 }
  }),
  prisma.workCenterType.updateMany({
    where: { centerType: 'SEWING' },
    data: { sequence: 2 }
  }),
  prisma.workCenterType.updateMany({
    where: { centerType: 'BUTTON' },
    data: { sequence: 3 }
  }),
  prisma.workCenterType.updateMany({
    where: { centerType: 'IRON_PACKING' },
    data: { sequence: 4 }
  }),
  prisma.workCenterType.updateMany({
    where: { centerType: 'WASHING' },
    data: { sequence: 5 }
  })
]);
```

---

## STEP 3: BACKEND API IMPLEMENTATION

### A. Create Transaction Service (services/bulkTransactions.ts)

```typescript
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Helper: Parse size quantities from Json
function parseSizeQty(json: any): { xs: number, s: number, m: number, l: number, xl: number, xxl: number, xxxl: number } {
  return {
    xs: json?.xs || 0,
    s: json?.s || 0,
    m: json?.m || 0,
    l: json?.l || 0,
    xl: json?.xl || 0,
    xxl: json?.xxl || 0,
    xxxl: json?.xxxl || 0
  };
}

// Helper: Sum all sizes
function sumSizes(qty: any): number {
  const parsed = parseSizeQty(qty);
  return parsed.xs + parsed.s + parsed.m + parsed.l + parsed.xl + parsed.xxl + parsed.xxxl;
}

// 1. ASSIGN Transaction (Only to CUTTING)
export async function createAssignTransaction(data: {
  bulkId: number;
  flowId: number;
  assignQty: any; // {xs: 10, s: 20, ...}
  date: Date;
  note?: string;
}) {
  // Validate: Can only assign to CUTTING (sequence = 1)
  const flow = await prisma.flows.findUnique({
    where: { id: data.flowId },
    include: { bulkCenter: { include: { center: { include: { workCenterTypes: true } } } } }
  });
  
  const centerType = flow.bulkCenter.center.workCenterTypes.find(wct => wct.sequence === 1);
  if (!centerType || centerType.centerType !== 'CUTTING') {
    throw new Error('Can only assign items to CUTTING center');
  }

  return await prisma.bulkFlowRecords.create({
    data: {
      flowId: data.flowId,
      excelId: 0, // Generate appropriate ID
      date: data.date,
      type: 'ASSIGN',
      finishedQty: data.assignQty,
      note: data.note
    }
  });
}

// 2. COMPLETION Transaction (at current stage)
export async function createCompletionTransaction(data: {
  flowId: number;
  finishedQty: any;
  damageQty: any;
  date: Date;
  note?: string;
}) {
  // Calculate available pending
  const available = await getAvailableQuantitiesForFlow(data.flowId);
  
  const totalCompleting = sumSizes(data.finishedQty) + sumSizes(data.damageQty);
  const totalPending = sumSizes(available.pending);
  
  if (totalCompleting > totalPending) {
    throw new Error(`Insufficient pending. Available: ${totalPending}, Attempting: ${totalCompleting}`);
  }

  return await prisma.bulkFlowRecords.create({
    data: {
      flowId: data.flowId,
      excelId: 0,
      date: data.date,
      type: 'COMPLETION',
      finishedQty: data.finishedQty,
      damageQty: data.damageQty,
      note: data.note
    }
  });
}

// 3. TRANSFER Transaction (to next sequential stage)
export async function createTransferTransaction(data: {
  flowId: number;
  toStageId: number;
  transferQty: any;
  date: Date;
  note?: string;
}) {
  // Validate sequential order
  const fromFlow = await getFlowWithStageInfo(data.flowId);
  const toStage = await getStageSequence(data.toStageId);
  
  if (toStage.sequence !== fromFlow.sequence + 1) {
    throw new Error('Normal transfers must go to next sequential stage');
  }

  // Check available finished
  const available = await getAvailableQuantitiesForFlow(data.flowId);
  const requesting = sumSizes(data.transferQty);
  const availableFinished = sumSizes(available.finishedAvailable);
  
  if (requesting > availableFinished) {
    throw new Error(`Insufficient finished. Available: ${availableFinished}, Requested: ${requesting}`);
  }

  return await prisma.bulkFlowRecords.create({
    data: {
      flowId: data.flowId,
      excelId: 0,
      date: data.date,
      type: 'TRANSFER',
      transferQty: data.transferQty,
      toStageId: data.toStageId,
      toStage: toStage.name,
      note: data.note
    }
  });
}

// 4. REWORK Transaction (send items back to earlier stage)
export async function createReworkTransaction(data: {
  flowId: number;
  reworkToStageId: number;
  reworkQty: any;
  causeStageId: number;
  reworkFromDamage: boolean;
  date: Date;
  note?: string;
}) {
  const fromFlow = await getFlowWithStageInfo(data.flowId);
  const toStage = await getStageSequence(data.reworkToStageId);
  
  // Validate backward flow
  if (toStage.sequence >= fromFlow.sequence) {
    throw new Error('Rework must go to an earlier stage');
  }

  // Check availability
  const available = await getAvailableQuantitiesForFlow(data.flowId);
  const requesting = sumSizes(data.reworkQty);
  
  if (data.reworkFromDamage) {
    const availableDamage = sumSizes(available.damageAvailable);
    if (requesting > availableDamage) {
      throw new Error(`Insufficient damage. Available: ${availableDamage}, Requested: ${requesting}`);
    }
  } else {
    const availableFinished = sumSizes(available.finishedAvailable);
    if (requesting > availableFinished) {
      throw new Error(`Insufficient finished. Available: ${availableFinished}, Requested: ${requesting}`);
    }
  }

  return await prisma.bulkFlowRecords.create({
    data: {
      flowId: data.flowId,
      excelId: 0,
      date: data.date,
      type: 'REWORK',
      reworkQty: data.reworkQty,
      reworkToStageId: data.reworkToStageId,
      reworkToStageName: toStage.name,
      causeStageId: data.causeStageId,
      reworkFromDamage: data.reworkFromDamage,
      note: data.note
    }
  });
}

// 5. REWORK_COMPLETION Transaction
export async function createReworkCompletionTransaction(data: {
  flowId: number;
  reworkFinishedQty: any;
  reworkDamageQty: any;
  date: Date;
  note?: string;
}) {
  const available = await getAvailableQuantitiesForFlow(data.flowId);
  
  const totalCompleting = sumSizes(data.reworkFinishedQty) + sumSizes(data.reworkDamageQty);
  const reworkPending = sumSizes(available.reworkPending);
  
  if (totalCompleting > reworkPending) {
    throw new Error(`Insufficient rework pending. Available: ${reworkPending}, Attempting: ${totalCompleting}`);
  }

  return await prisma.bulkFlowRecords.create({
    data: {
      flowId: data.flowId,
      excelId: 0,
      date: data.date,
      type: 'REWORK_COMPLETION',
      reworkFinishedQty: data.reworkFinishedQty,
      reworkDamageQty: data.reworkDamageQty,
      note: data.note
    }
  });
}

// 6. REWORK_TRANSFER Transaction (with optional normal flow conversion)
export async function createReworkTransferTransaction(data: {
  flowId: number;
  reworkTransferToStageId: number;
  reworkTransferQty: any;
  convertToNormalFlow: boolean;
  date: Date;
  note?: string;
}) {
  const available = await getAvailableQuantitiesForFlow(data.flowId);
  const requesting = sumSizes(data.reworkTransferQty);
  const reworkFinishedAvailable = sumSizes(available.reworkFinishedAvailable);
  
  if (requesting > reworkFinishedAvailable) {
    throw new Error(`Insufficient rework finished. Available: ${reworkFinishedAvailable}, Requested: ${requesting}`);
  }

  if (data.convertToNormalFlow) {
    // Create TWO transactions
    
    // 1. REWORK_TRANSFER (to track it was moved)
    await prisma.bulkFlowRecords.create({
      data: {
        flowId: data.flowId,
        excelId: 0,
        date: data.date,
        type: 'REWORK_TRANSFER',
        reworkTransferQty: data.reworkTransferQty,
        reworkTransferToStageId: data.reworkTransferToStageId,
        convertToNormalFlow: true,
        note: `Converted to normal flow - ${data.note || ''}`
      }
    });
    
    // 2. ASSIGN (to add to normal flow at target)
    const targetFlow = await getFlowForStage(data.reworkTransferToStageId);
    return await prisma.bulkFlowRecords.create({
      data: {
        flowId: targetFlow.id,
        excelId: 0,
        date: data.date,
        type: 'ASSIGN',
        finishedQty: data.reworkTransferQty,
        note: `From rework conversion - ${data.note || ''}`
      }
    });
  } else {
    // Normal rework transfer (stays in rework flow)
    return await prisma.bulkFlowRecords.create({
      data: {
        flowId: data.flowId,
        excelId: 0,
        date: data.date,
        type: 'REWORK_TRANSFER',
        reworkTransferQty: data.reworkTransferQty,
        reworkTransferToStageId: data.reworkTransferToStageId,
        convertToNormalFlow: false,
        note: data.note
      }
    });
  }
}

// 7. ROLLBACK Transaction (delete latest only)
export async function rollbackTransaction(transactionId: number) {
  // Get the transaction
  const txn = await prisma.bulkFlowRecords.findUnique({
    where: { id: transactionId }
  });
  
  if (!txn) {
    throw new Error('Transaction not found');
  }
  
  // Verify it's the latest
  const latest = await prisma.bulkFlowRecords.findFirst({
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
  });
  
  if (latest.id !== transactionId) {
    throw new Error('Can only rollback the most recent transaction');
  }
  
  // Delete it
  return await prisma.bulkFlowRecords.delete({
    where: { id: transactionId }
  });
}

// Helper: Get available quantities for a flow
async function getAvailableQuantitiesForFlow(flowId: number) {
  const transactions = await prisma.bulkFlowRecords.findMany({
    where: { flowId }
  });

  // Initialize all quantities
  const result = {
    // Normal flow
    assigned: { xs: 0, s: 0, m: 0, l: 0, xl: 0, xxl: 0, xxxl: 0 },
    pending: { xs: 0, s: 0, m: 0, l: 0, xl: 0, xxl: 0, xxxl: 0 },
    finished: { xs: 0, s: 0, m: 0, l: 0, xl: 0, xxl: 0, xxxl: 0 },
    damage: { xs: 0, s: 0, m: 0, l: 0, xl: 0, xxl: 0, xxxl: 0 },
    finishedAvailable: { xs: 0, s: 0, m: 0, l: 0, xl: 0, xxl: 0, xxxl: 0 },
    damageAvailable: { xs: 0, s: 0, m: 0, l: 0, xl: 0, xxl: 0, xxxl: 0 },
    
    // Rework flow
    reworkReceived: { xs: 0, s: 0, m: 0, l: 0, xl: 0, xxl: 0, xxxl: 0 },
    reworkPending: { xs: 0, s: 0, m: 0, l: 0, xl: 0, xxl: 0, xxxl: 0 },
    reworkFinished: { xs: 0, s: 0, m: 0, l: 0, xl: 0, xxl: 0, xxxl: 0 },
    reworkFinishedAvailable: { xs: 0, s: 0, m: 0, l: 0, xl: 0, xxl: 0, xxxl: 0 }
  };

  // Calculate each metric
  transactions.forEach(txn => {
    const sizes = ['xs', 's', 'm', 'l', 'xl', 'xxl', 'xxxl'];
    
    sizes.forEach(size => {
      // Normal flow calculations
      if (txn.type === 'ASSIGN') {
        result.assigned[size] += txn.finishedQty?.[size] || 0;
      }
      if (txn.type === 'COMPLETION') {
        result.finished[size] += txn.finishedQty?.[size] || 0;
        result.damage[size] += txn.damageQty?.[size] || 0;
      }
      if (txn.type === 'TRANSFER') {
        result.finishedAvailable[size] -= txn.transferQty?.[size] || 0;
      }
      if (txn.type === 'REWORK' && !txn.reworkFromDamage) {
        result.finishedAvailable[size] -= txn.reworkQty?.[size] || 0;
      }
      if (txn.type === 'REWORK' && txn.reworkFromDamage) {
        result.damageAvailable[size] -= txn.reworkQty?.[size] || 0;
      }
      
      // Rework flow calculations
      if (txn.type === 'REWORK') {
        result.reworkReceived[size] += txn.reworkQty?.[size] || 0;
      }
      if (txn.type === 'REWORK_TRANSFER' && !txn.convertToNormalFlow) {
        result.reworkReceived[size] += txn.reworkTransferQty?.[size] || 0;
      }
      if (txn.type === 'REWORK_COMPLETION') {
        result.reworkFinished[size] += txn.reworkFinishedQty?.[size] || 0;
      }
      if (txn.type === 'REWORK_TRANSFER') {
        result.reworkFinishedAvailable[size] -= txn.reworkTransferQty?.[size] || 0;
      }
    });
  });

  // Calculate derived values
  const sizes = ['xs', 's', 'm', 'l', 'xl', 'xxl', 'xxxl'];
  sizes.forEach(size => {
    result.pending[size] = result.assigned[size] - result.finished[size] - result.damage[size];
    result.finishedAvailable[size] = result.finished[size] + result.finishedAvailable[size];
    result.damageAvailable[size] = result.damage[size] + result.damageAvailable[size];
    result.reworkPending[size] = result.reworkReceived[size] - result.reworkFinished[size];
    result.reworkFinishedAvailable[size] = result.reworkFinished[size] + result.reworkFinishedAvailable[size];
  });

  return result;
}
```

---

## STEP 4: API ROUTES (routes/bulk-transactions.ts)

```typescript
import express from 'express';
import * as bulkTxService from '../services/bulkTransactions';

const router = express.Router();

router.post('/assign', async (req, res) => {
  try {
    const result = await bulkTxService.createAssignTransaction(req.body);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/complete', async (req, res) => {
  try {
    const result = await bulkTxService.createCompletionTransaction(req.body);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/transfer', async (req, res) => {
  try {
    const result = await bulkTxService.createTransferTransaction(req.body);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/rework', async (req, res) => {
  try {
    const result = await bulkTxService.createReworkTransaction(req.body);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/complete-rework', async (req, res) => {
  try {
    const result = await bulkTxService.createReworkCompletionTransaction(req.body);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/transfer-rework', async (req, res) => {
  try {
    const result = await bulkTxService.createReworkTransferTransaction(req.body);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/available/:flowId', async (req, res) => {
  try {
    const result = await bulkTxService.getAvailableQuantitiesForFlow(
      parseInt(req.params.flowId)
    );
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id/rollback', async (req, res) => {
  try {
    await bulkTxService.rollbackTransaction(parseInt(req.params.id));
    res.json({ success: true });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

export default router;
```

---

## STEP 5: FRONTEND COMPONENTS

### A. Rework Form with "From Damage" Option
```typescript
// components/ReworkForm.tsx
import { useState } from 'react';

export function ReworkForm({ bulkId, flowId }) {
  const [reworkFromDamage, setReworkFromDamage] = useState(false);
  const [quantities, setQuantities] = useState({
    xs: 0, s: 0, m: 0, l: 0, xl: 0, xxl: 0, xxxl: 0
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    await fetch('/api/bulk-transactions/rework', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        flowId,
        reworkQty: quantities,
        reworkToStageId: selectedStage.id,
        causeStageId: causeStage.id,
        reworkFromDamage,  // ✨ KEY FEATURE
        date: new Date()
      })
    });
  };

  return (
    <form onSubmit={handleSubmit}>
      {/* Radio buttons for source */}
      <div>
        <label>
          <input
            type="radio"
            checked={!reworkFromDamage}
            onChange={() => setReworkFromDamage(false)}
          />
          From Finished Items
        </label>
        <label>
          <input
            type="radio"
            checked={reworkFromDamage}
            onChange={() => setReworkFromDamage(true)}
          />
          From Damaged Items  {/* ✨ NEW OPTION */}
        </label>
      </div>
      
      {/* Quantity inputs... */}
    </form>
  );
}
```

### B. Rework Transfer with Conversion
```typescript
// components/ReworkTransferForm.tsx
export function ReworkTransferForm({ flowId }) {
  const [convertToNormalFlow, setConvertToNormalFlow] = useState(false);

  return (
    <form>
      {/* Quantity inputs... */}
      
      {/* Conversion checkbox */}
      <label>
        <input
          type="checkbox"
          checked={convertToNormalFlow}
          onChange={(e) => setConvertToNormalFlow(e.target.checked)}
        />
        Convert to Normal Production Flow  {/* ✨ KEY FEATURE */}
      </label>
      
      {convertToNormalFlow && (
        <p className="success">
          ✅ Items will be added to Assigned/Pending at target stage (normal production)
        </p>
      )}
    </form>
  );
}
```

---

## STEP 6: BUSINESS RULES SUMMARY

### Transaction Flow Rules:
```
ASSIGN:
  ✓ Only to CUTTING (sequence = 1)
  ✓ Creates assigned/pending quantities

COMPLETION:
  ✓ At current stage
  ✓ Pending must be >= (finished + damage)

TRANSFER:
  ✓ Must go to next sequential stage (sequence + 1)
  ✓ Finished available must be >= transfer qty

REWORK:
  ✓ Must go to earlier stage (sequence < current)
  ✓ Can be from finished OR damage (reworkFromDamage flag)
  ✓ Available qty checked based on source

REWORK_COMPLETION:
  ✓ At current stage
  ✓ Rework pending must be >= (finished + damage)

REWORK_TRANSFER:
  ✓ Can go to ANY stage (no restrictions!)
  ✓ If convertToNormalFlow = true:
    - Creates REWORK_TRANSFER + ASSIGN
    - Items join normal production at target
  ✓ If convertToNormalFlow = false:
    - Creates only REWORK_TRANSFER
    - Items join rework flow at target
```

---

## MIGRATION CHECKLIST

- [ ] Update Prisma schema with new fields
- [ ] Run `npx prisma migrate dev --name add-dual-flow-tracking`
- [ ] Seed stage sequences
- [ ] Implement transaction service functions
- [ ] Create API routes
- [ ] Build frontend forms
- [ ] Test all 6 transaction types
- [ ] Test rollback functionality
- [ ] Update existing UI to show dual flows

---

## KEY DIFFERENCES FROM YOUR CURRENT SYSTEM

1. **Separate Rework Tracking**: Your current system uses `BulkFlowRecordType.RETURN`. The new system has dedicated REWORK types with more fields.

2. **Json Quantities**: Instead of separate `BulkFlowRecordQtys` table, we use Json fields for flexibility.

3. **Dual Flow Metrics**: Summary calculations now return BOTH normal and rework metrics separately.

4. **Stage Sequences**: Added to enable validation of sequential vs flexible transfers.

5. **Conversion Feature**: Rework items can be converted back to normal production - this is new!

---

**RESULT:** Your system will have advanced production tracking with complete rework lifecycle management integrated into your existing Prisma schema! 🚀
