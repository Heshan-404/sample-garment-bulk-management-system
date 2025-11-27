-- Seed data for NEW workflow (Completion + Transfer system)

-- Create batches
INSERT INTO batches (batch_no, style, color) VALUES
  ('BATCH-001', 'T-Shirt', 'Navy Blue'),
  ('BATCH-002', 'Polo Shirt', 'White');

-- Sizes for BATCH-001
INSERT INTO batch_sizes (batch_id, size, initial_qty) VALUES
  (1, 'S', 20),
  (1, 'M', 50),
  (1, 'L', 80),
  (1, 'XL', 30);

-- Sizes for BATCH-002
INSERT INTO batch_sizes (batch_id, size, initial_qty) VALUES
  (2, 'M', 60),
  (2, 'L', 40),
  (2, 'XL', 20);

-- BATCH-001, Size L workflow example:

-- 1. Assign to Cutting
INSERT INTO stage_transactions 
  (batch_id, size, transaction_type, stage_id, assign_qty, remarks)
VALUES 
  (1, 'L', 'ASSIGN', 1, 80, 'Initial assignment to cutting');

-- 2. Complete at Cutting (75 finished, 5 damage)
INSERT INTO stage_transactions 
  (batch_id, size, transaction_type, stage_id, finished_qty, damage_qty, remarks)
VALUES 
  (1, 'L', 'COMPLETION', 1, 75, 5, 'Cutting completed');

-- 3. Transfer 50 from Cutting to Sewing
INSERT INTO stage_transactions 
  (batch_id, size, transaction_type, stage_id, transfer_qty, to_stage_id, remarks)
VALUES 
  (1, 'L', 'TRANSFER', 1, 50, 2, 'Transferred to sewing');

-- 4. Complete at Sewing (45 finished, 3 damage, 2 still pending)
INSERT INTO stage_transactions 
  (batch_id, size, transaction_type, stage_id, finished_qty, damage_qty, remarks)
VALUES 
  (1, 'L', 'COMPLETION', 2, 45, 3, 'Sewing completed');

-- 5. Transfer 40 from Sewing to Button
INSERT INTO stage_transactions 
  (batch_id, size, transaction_type, stage_id, transfer_qty, to_stage_id, remarks)
VALUES 
  (1, 'L', 'TRANSFER', 2, 40, 3, 'Transferred to button stage');

-- BATCH-001, Size M example:

-- Assign to Cutting
INSERT INTO stage_transactions 
  (batch_id, size, transaction_type, stage_id, assign_qty, remarks)
VALUES 
  (1, 'M', 'ASSIGN', 1, 50, 'Initial assignment');

-- Complete at Cutting
INSERT INTO stage_transactions 
  (batch_id, size, transaction_type, stage_id, finished_qty, damage_qty, remarks)
VALUES 
  (1, 'M', 'COMPLETION', 1, 48, 2, 'Cutting done');
