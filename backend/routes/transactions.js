const express = require('express');
const router = express.Router();
const pool = require('../db/config');

// POST - Assign items to a stage
router.post('/assign', async (req, res) => {
    const client = await pool.connect();

    try {
        const { batch_id, size, stage_id, assign_qty, remarks } = req.body;

        if (!batch_id || !size || !stage_id || !assign_qty) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        await client.query('BEGIN');

        // Verify batch and size exist
        const check = await client.query(
            'SELECT id FROM batch_sizes WHERE batch_id = $1 AND size = $2',
            [batch_id, size]
        );
        if (check.rows.length === 0) {
            throw new Error('Batch or size not found');
        }

        // Insert assign transaction
        const result = await client.query(
            `INSERT INTO stage_transactions 
       (batch_id, size, transaction_type, stage_id, assign_qty, remarks)
       VALUES ($1, $2, 'ASSIGN', $3, $4, $5)
       RETURNING *`,
            [batch_id, size, stage_id, assign_qty, remarks]
        );

        await client.query('COMMIT');
        res.status(201).json(result.rows[0]);

    } catch (error) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: error.message });
    } finally {
        client.release();
    }
});

// POST - Complete REGULAR items at current stage
router.post('/complete', async (req, res) => {
    const client = await pool.connect();

    try {
        const { batch_id, size, stage_id, finished_qty, damage_qty, remarks } = req.body;

        if (!batch_id || !size || !stage_id || finished_qty === undefined || damage_qty === undefined) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        await client.query('BEGIN');

        // Check available REGULAR pending quantity
        // Need to check: Direct assigns + Transfers IN - Completed
        const assignedDirect = await pool.query(
            `SELECT COALESCE(SUM(assign_qty), 0) as total
             FROM stage_transactions
             WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'ASSIGN'`,
            [batch_id, size, stage_id]
        );

        const transferredIn = await pool.query(
            `SELECT COALESCE(SUM(transfer_qty), 0) as total
             FROM stage_transactions
             WHERE batch_id = $1 AND size = $2 AND to_stage_id = $3 AND transaction_type = 'TRANSFER'`,
            [batch_id, size, stage_id]
        );

        const completed = await pool.query(
            `SELECT COALESCE(SUM(finished_qty + damage_qty), 0) as total
             FROM stage_transactions
             WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'COMPLETION'`,
            [batch_id, size, stage_id]
        );

        const availableQty = parseInt(assignedDirect.rows[0].total) + parseInt(transferredIn.rows[0].total) - parseInt(completed.rows[0].total);
        const totalCompleting = parseInt(finished_qty) + parseInt(damage_qty);

        if (totalCompleting > availableQty) {
            throw new Error(`Insufficient pending quantity. Available: ${availableQty}, Attempting: ${totalCompleting}`);
        }

        // Insert completion transaction
        const result = await client.query(
            `INSERT INTO stage_transactions 
       (batch_id, size, transaction_type, stage_id, finished_qty, damage_qty, remarks)
       VALUES ($1, $2, 'COMPLETION', $3, $4, $5, $6)
       RETURNING *`,
            [batch_id, size, stage_id, finished_qty, damage_qty, remarks]
        );

        await client.query('COMMIT');
        res.status(201).json(result.rows[0]);

    } catch (error) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: error.message });
    } finally {
        client.release();
    }
});

// POST - Complete REWORK items at current stage (separate from regular!)
router.post('/complete-rework', async (req, res) => {
    const client = await pool.connect();

    try {
        const { batch_id, size, stage_id, rework_finished_qty, rework_damage_qty, remarks } = req.body;

        if (!batch_id || !size || !stage_id || rework_finished_qty === undefined || rework_damage_qty === undefined) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        await client.query('BEGIN');

        // Check available REWORK pending quantity
        // Need to check: Rework received + Rework transfers IN - Rework completed
        const reworkFromRework = await pool.query(
            `SELECT COALESCE(SUM(rework_qty), 0) as total
             FROM stage_transactions
             WHERE batch_id = $1 AND size = $2 AND rework_to_stage_id = $3 AND transaction_type = 'REWORK'`,
            [batch_id, size, stage_id]
        );

        const reworkFromTransfer = await pool.query(
            `SELECT COALESCE(SUM(rework_transfer_qty), 0) as total
             FROM stage_transactions
             WHERE batch_id = $1 AND size = $2 AND rework_transfer_to_stage_id = $3 AND transaction_type = 'REWORK_TRANSFER'`,
            [batch_id, size, stage_id]
        );

        const reworkCompleted = await pool.query(
            `SELECT COALESCE(SUM(rework_finished_qty + rework_damage_qty), 0) as total
             FROM stage_transactions
             WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'REWORK_COMPLETION'`,
            [batch_id, size, stage_id]
        );

        const availableQty = parseInt(reworkFromRework.rows[0].total) + parseInt(reworkFromTransfer.rows[0].total) - parseInt(reworkCompleted.rows[0].total);
        const totalCompleting = parseInt(rework_finished_qty) + parseInt(rework_damage_qty);

        if (totalCompleting > availableQty) {
            throw new Error(`Insufficient rework pending. Available: ${availableQty}, Attempting: ${totalCompleting}`);
        }

        // Insert rework completion transaction
        const result = await client.query(
            `INSERT INTO stage_transactions 
       (batch_id, size, transaction_type, stage_id, rework_finished_qty, rework_damage_qty, remarks)
       VALUES ($1, $2, 'REWORK_COMPLETION', $3, $4, $5, $6)
       RETURNING *`,
            [batch_id, size, stage_id, rework_finished_qty, rework_damage_qty, remarks]
        );

        await client.query('COMMIT');
        res.status(201).json(result.rows[0]);

    } catch (error) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: error.message });
    } finally {
        client.release();
    }
});

// POST - Transfer REGULAR finished items to next stage
router.post('/transfer', async (req, res) => {
    const client = await pool.connect();

    try {
        const { batch_id, size, stage_id, to_stage_id, transfer_qty, remarks } = req.body;

        if (!batch_id || !size || !stage_id || !to_stage_id || !transfer_qty) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        await client.query('BEGIN');

        // Verify sequential stage order
        const stageCheck = await client.query(
            `SELECT fs.sequence as from_seq, ts.sequence as to_seq
       FROM stages fs, stages ts
       WHERE fs.id = $1 AND ts.id = $2`,
            [stage_id, to_stage_id]
        );

        if (stageCheck.rows.length === 0) {
            throw new Error('Invalid stage IDs');
        }

        const { from_seq, to_seq } = stageCheck.rows[0];
        if (to_seq !== from_seq + 1) {
            throw new Error('Regular transfer must be to the next sequential stage');
        }

        // Check available REGULAR finished quantity
        const available = await client.query(
            `SELECT 
        COALESCE(SUM(CASE WHEN transaction_type = 'COMPLETION' THEN finished_qty ELSE 0 END), 0) -
        COALESCE(SUM(CASE WHEN transaction_type = 'TRANSFER' THEN transfer_qty ELSE 0 END), 0) -
        COALESCE(SUM(CASE WHEN transaction_type = 'REWORK' THEN rework_qty ELSE 0 END), 0)
        as available
       FROM stage_transactions
       WHERE batch_id = $1 AND size = $2 AND stage_id = $3`,
            [batch_id, size, stage_id]
        );

        const availableFinished = parseInt(available.rows[0].available);

        if (transfer_qty > availableFinished) {
            throw new Error(`Insufficient finished quantity. Available: ${availableFinished}, Requested: ${transfer_qty}`);
        }

        // Insert transfer transaction
        const result = await client.query(
            `INSERT INTO stage_transactions 
       (batch_id, size, transaction_type, stage_id, transfer_qty, to_stage_id, remarks)
       VALUES ($1, $2, 'TRANSFER', $3, $4, $5, $6)
       RETURNING *`,
            [batch_id, size, stage_id, transfer_qty, to_stage_id, remarks]
        );

        await client.query('COMMIT');
        res.status(201).json(result.rows[0]);

    } catch (error) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: error.message });
    } finally {
        client.release();
    }
});

// POST - Transfer REWORK finished items (can go to ANY stage!) OR convert to normal flow
router.post('/transfer-rework', async (req, res) => {
    const client = await pool.connect();

    try {
        const { batch_id, size, stage_id, rework_transfer_to_stage_id, rework_transfer_qty, convert_to_normal_flow, remarks } = req.body;

        if (!batch_id || !size || !stage_id || !rework_transfer_to_stage_id || !rework_transfer_qty) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        await client.query('BEGIN');

        // Rework can go to ANY stage (no sequential restriction!)
        const stageCheck = await client.query(
            'SELECT id FROM stages WHERE id IN ($1, $2)',
            [stage_id, rework_transfer_to_stage_id]
        );

        if (stageCheck.rows.length !== 2) {
            throw new Error('Invalid stage IDs');
        }

        // Check available REWORK finished quantity
        const available = await client.query(
            `SELECT 
        COALESCE(SUM(CASE WHEN transaction_type = 'REWORK_COMPLETION' THEN rework_finished_qty ELSE 0 END), 0) -
        COALESCE(SUM(CASE WHEN transaction_type = 'REWORK_TRANSFER' THEN rework_transfer_qty ELSE 0 END), 0)
        as available
       FROM stage_transactions
       WHERE batch_id = $1 AND size = $2 AND stage_id = $3`,
            [batch_id, size, stage_id]
        );

        const availableFinished = parseInt(available.rows[0].available);

        if (rework_transfer_qty > availableFinished) {
            throw new Error(`Insufficient rework finished. Available: ${availableFinished}, Requested: ${rework_transfer_qty}`);
        }

        if (convert_to_normal_flow) {
            // Create TWO transactions:
            // 1. REWORK_TRANSFER (to track it was moved)
            await client.query(
                `INSERT INTO stage_transactions 
           (batch_id, size, transaction_type, stage_id, rework_transfer_qty, rework_transfer_to_stage_id, convert_to_normal_flow, remarks)
           VALUES ($1, $2, 'REWORK_TRANSFER', $3, $4, $5, TRUE, $6)`,
                [batch_id, size, stage_id, rework_transfer_qty, rework_transfer_to_stage_id, `Converted to normal flow - ${remarks || ''}`]
            );

            // 2. ASSIGN (to add to normal flow at target stage)
            const result = await client.query(
                `INSERT INTO stage_transactions 
           (batch_id, size, transaction_type, stage_id, assign_qty, remarks)
           VALUES ($1, $2, 'ASSIGN', $3, $4, $5)
           RETURNING *`,
                [batch_id, size, rework_transfer_to_stage_id, rework_transfer_qty, `From rework conversion - ${remarks || ''}`]
            );

            await client.query('COMMIT');
            res.status(201).json(result.rows[0]);
        } else {
            // Normal rework transfer (stays in rework flow)
            const result = await client.query(
                `INSERT INTO stage_transactions 
           (batch_id, size, transaction_type, stage_id, rework_transfer_qty, rework_transfer_to_stage_id, convert_to_normal_flow, remarks)
           VALUES ($1, $2, 'REWORK_TRANSFER', $3, $4, $5, FALSE, $6)
           RETURNING *`,
                [batch_id, size, stage_id, rework_transfer_qty, rework_transfer_to_stage_id, remarks]
            );

            await client.query('COMMIT');
            res.status(201).json(result.rows[0]);
        }

    } catch (error) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: error.message });
    } finally {
        client.release();
    }
});

// POST - Send finished OR damaged items back for rework (creates rework pending at target stage)
router.post('/rework', async (req, res) => {
    const client = await pool.connect();

    try {
        const { batch_id, size, stage_id, rework_to_stage_id, rework_qty, cause_stage_id, rework_from_damage, remarks } = req.body;

        if (!batch_id || !size || !stage_id || !rework_to_stage_id || !rework_qty || !cause_stage_id) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        await client.query('BEGIN');

        // Verify backward stage order
        const stageCheck = await client.query(
            `SELECT fs.sequence as from_seq, ts.sequence as to_seq
       FROM stages fs, stages ts
       WHERE fs.id = $1 AND ts.id = $2`,
            [stage_id, rework_to_stage_id]
        );

        if (stageCheck.rows.length === 0) {
            throw new Error('Invalid stage IDs');
        }

        const { from_seq, to_seq } = stageCheck.rows[0];
        if (to_seq >= from_seq) {
            throw new Error('Rework must go to an earlier stage');
        }

        // Check available quantity based on rework_from_damage flag
        let availableQty;

        if (rework_from_damage) {
            // Check damage qty
            const damage = await client.query(
                `SELECT COALESCE(SUM(damage_qty), 0) as total
                 FROM stage_transactions
                 WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'COMPLETION'`,
                [batch_id, size, stage_id]
            );

            const damageUsed = await client.query(
                `SELECT COALESCE(SUM(rework_qty), 0) as total
                 FROM stage_transactions
                 WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'REWORK' AND rework_from_damage = TRUE`,
                [batch_id, size, stage_id]
            );

            availableQty = parseInt(damage.rows[0].total) - parseInt(damageUsed.rows[0].total);

            if (rework_qty > availableQty) {
                throw new Error(`Insufficient damage quantity. Available: ${availableQty}, Requested: ${rework_qty}`);
            }
        } else {
            // Check finished qty
            const available = await client.query(
                `SELECT 
            COALESCE(SUM(CASE WHEN transaction_type = 'COMPLETION' THEN finished_qty ELSE 0 END), 0) -
            COALESCE(SUM(CASE WHEN transaction_type = 'TRANSFER' THEN transfer_qty ELSE 0 END), 0) -
            COALESCE(SUM(CASE WHEN transaction_type = 'REWORK' AND rework_from_damage = FALSE THEN rework_qty ELSE 0 END), 0)
            as available
           FROM stage_transactions
           WHERE batch_id = $1 AND size = $2 AND stage_id = $3`,
                [batch_id, size, stage_id]
            );

            availableQty = parseInt(available.rows[0].available);

            if (rework_qty > availableQty) {
                throw new Error(`Insufficient finished quantity. Available: ${availableQty}, Requested: ${rework_qty}`);
            }
        }

        // Insert rework transaction
        const result = await client.query(
            `INSERT INTO stage_transactions 
       (batch_id, size, transaction_type, stage_id, rework_qty, rework_to_stage_id, cause_stage_id, rework_from_damage, remarks)
       VALUES ($1, $2, 'REWORK', $3, $4, $5, $6, $7, $8)
       RETURNING *`,
            [batch_id, size, stage_id, rework_qty, rework_to_stage_id, cause_stage_id, rework_from_damage || false, remarks]
        );

        await client.query('COMMIT');
        res.status(201).json(result.rows[0]);

    } catch (error) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: error.message });
    } finally {
        client.release();
    }
});


// GET - Get available quantities for a batch/size/stage
router.get('/available/:batch_id/:size/:stage_id', async (req, res) => {
    try {
        const { batch_id, size, stage_id } = req.params;

        // Regular pending
        const assignedDirect = await pool.query(
            `SELECT COALESCE(SUM(assign_qty), 0) as total
       FROM stage_transactions
       WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'ASSIGN'`,
            [batch_id, size, stage_id]
        );

        const transferredIn = await pool.query(
            `SELECT COALESCE(SUM(transfer_qty), 0) as total
       FROM stage_transactions
       WHERE batch_id = $1 AND size = $2 AND to_stage_id = $3 AND transaction_type = 'TRANSFER'`,
            [batch_id, size, stage_id]
        );

        const completed = await pool.query(
            `SELECT COALESCE(SUM(finished_qty + damage_qty), 0) as total
       FROM stage_transactions
       WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'COMPLETION'`,
            [batch_id, size, stage_id]
        );

        const pending = parseInt(assignedDirect.rows[0].total) + parseInt(transferredIn.rows[0].total) - parseInt(completed.rows[0].total);

        // Regular finished available
        const finished = await pool.query(
            `SELECT COALESCE(SUM(finished_qty), 0) as total
       FROM stage_transactions
       WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'COMPLETION'`,
            [batch_id, size, stage_id]
        );

        const transferred = await pool.query(
            `SELECT COALESCE(SUM(transfer_qty), 0) as total
       FROM stage_transactions
       WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'TRANSFER'`,
            [batch_id, size, stage_id]
        );

        const sentToRework = await pool.query(
            `SELECT COALESCE(SUM(rework_qty), 0) as total
       FROM stage_transactions
       WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'REWORK'`,
            [batch_id, size, stage_id]
        );

        const finishedAvailable = parseInt(finished.rows[0].total) - parseInt(transferred.rows[0].total) - parseInt(sentToRework.rows[0].total);

        // Damage available
        const damage = await pool.query(
            `SELECT COALESCE(SUM(damage_qty), 0) as total
       FROM stage_transactions
       WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'COMPLETION'`,
            [batch_id, size, stage_id]
        );

        const damageUsed = await pool.query(
            `SELECT COALESCE(SUM(rework_qty), 0) as total
       FROM stage_transactions
       WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'REWORK' AND rework_from_damage = TRUE`,
            [batch_id, size, stage_id]
        );

        const damageAvailable = parseInt(damage.rows[0].total) - parseInt(damageUsed.rows[0].total);

        // Rework pending
        const reworkFromRework = await pool.query(
            `SELECT COALESCE(SUM(rework_qty), 0) as total
       FROM stage_transactions
       WHERE batch_id = $1 AND size = $2 AND rework_to_stage_id = $3 AND transaction_type = 'REWORK'`,
            [batch_id, size, stage_id]
        );

        const reworkFromTransfer = await pool.query(
            `SELECT COALESCE(SUM(rework_transfer_qty), 0) as total
       FROM stage_transactions
       WHERE batch_id = $1 AND size = $2 AND rework_transfer_to_stage_id = $3 AND transaction_type = 'REWORK_TRANSFER' AND convert_to_normal_flow = FALSE`,
            [batch_id, size, stage_id]
        );

        const reworkCompleted = await pool.query(
            `SELECT COALESCE(SUM(rework_finished_qty + rework_damage_qty), 0) as total
       FROM stage_transactions
       WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'REWORK_COMPLETION'`,
            [batch_id, size, stage_id]
        );

        const reworkPending = parseInt(reworkFromRework.rows[0].total) + parseInt(reworkFromTransfer.rows[0].total) - parseInt(reworkCompleted.rows[0].total);

        // Rework finished available
        const reworkFinished = await pool.query(
            `SELECT COALESCE(SUM(rework_finished_qty), 0) as total
       FROM stage_transactions
       WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'REWORK_COMPLETION'`,
            [batch_id, size, stage_id]
        );

        const reworkTransferred = await pool.query(
            `SELECT COALESCE(SUM(rework_transfer_qty), 0) as total
       FROM stage_transactions
       WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'REWORK_TRANSFER'`,
            [batch_id, size, stage_id]
        );

        const reworkFinishedAvailable = parseInt(reworkFinished.rows[0].total) - parseInt(reworkTransferred.rows[0].total);

        res.json({
            pending,
            finished_available: finishedAvailable,
            damage_available: damageAvailable,
            rework_pending: reworkPending,
            rework_finished_available: reworkFinishedAvailable
        });

    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// DELETE - Rollback the latest transaction
router.delete('/:id/rollback', async (req, res) => {
    const client = await pool.connect();

    try {
        const { id } = req.params;

        await client.query('BEGIN');

        // Get the transaction
        const txn = await client.query(
            'SELECT * FROM stage_transactions WHERE id = $1',
            [id]
        );

        if (txn.rows.length === 0) {
            throw new Error('Transaction not found');
        }

        // Verify it's the most recent transaction
        const latest = await client.query(
            `SELECT id FROM stage_transactions 
       ORDER BY created_at DESC, id DESC 
       LIMIT 1`
        );

        if (latest.rows[0].id !== parseInt(id)) {
            throw new Error('Can only rollback the most recent transaction');
        }

        // Delete the transaction
        await client.query('DELETE FROM stage_transactions WHERE id = $1', [id]);

        await client.query('COMMIT');
        res.json({ success: true, message: 'Transaction rolled back successfully' });

    } catch (error) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: error.message });
    } finally {
        client.release();
    }
});

module.exports = router;
