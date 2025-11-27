const express = require('express');
const router = express.Router();
const pool = require('../db/config');

// POST forward movement (now with size)
router.post('/forward', async (req, res) => {
    const client = await pool.connect();

    try {
        const { batch_id, size, from_stage_id, to_stage_id, assign_qty, good_qty, damage_qty, remarks } = req.body;

        // Validation
        if (!batch_id || !size || !to_stage_id || assign_qty === undefined || good_qty === undefined || damage_qty === undefined) {
            return res.status(400).json({ error: 'Missing required fields: batch_id, size, to_stage_id, assign_qty, good_qty, damage_qty' });
        }

        await client.query('BEGIN');

        // Verify batch and size exist
        const batchSizeCheck = await client.query(
            'SELECT id FROM batch_sizes WHERE batch_id = $1 AND size = $2',
            [batch_id, size]
        );
        if (batchSizeCheck.rows.length === 0) {
            throw new Error('Batch or size not found');
        }

        // Verify stage sequences (forward only)
        if (from_stage_id) {
            const stageCheck = await client.query(
                `SELECT fs.sequence as from_seq, ts.sequence as to_seq
         FROM stages fs, stages ts
         WHERE fs.id = $1 AND ts.id = $2`,
                [from_stage_id, to_stage_id]
            );

            if (stageCheck.rows.length === 0) {
                throw new Error('Invalid stage IDs');
            }

            const { from_seq, to_seq } = stageCheck.rows[0];

            if (to_seq !== from_seq + 1) {
                throw new Error('Forward movement must follow sequence order');
            }
        }

        // Validate quantities
        if (assign_qty < 0 || good_qty < 0 || damage_qty < 0) {
            throw new Error('Quantities cannot be negative');
        }

        if (good_qty + damage_qty > assign_qty) {
            throw new Error('Good qty + Damage qty cannot exceed Assign qty');
        }

        // Insert movement
        const result = await client.query(
            `INSERT INTO stage_movements 
       (batch_id, size, movement_type, from_stage_id, to_stage_id, assign_qty, good_qty, damage_qty, remarks)
       VALUES ($1, $2, 'FORWARD', $3, $4, $5, $6, $7, $8)
       RETURNING *`,
            [batch_id, size, from_stage_id, to_stage_id, assign_qty, good_qty, damage_qty, remarks]
        );

        await client.query('COMMIT');
        res.status(201).json(result.rows[0]);

    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error creating forward movement:', error);
        res.status(400).json({ error: error.message });
    } finally {
        client.release();
    }
});

// POST rework movement (now with size)
router.post('/rework', async (req, res) => {
    const client = await pool.connect();

    try {
        const { batch_id, size, from_stage_id, to_stage_id, rework_qty, cause_stage_id, remarks } = req.body;

        // Validation
        if (!batch_id || !size || !from_stage_id || !to_stage_id || !rework_qty || !cause_stage_id) {
            return res.status(400).json({ error: 'Missing required fields: batch_id, size, from_stage_id, to_stage_id, rework_qty, cause_stage_id' });
        }

        await client.query('BEGIN');

        // Verify batch and size exist
        const batchSizeCheck = await client.query(
            'SELECT id FROM batch_sizes WHERE batch_id = $1 AND size = $2',
            [batch_id, size]
        );
        if (batchSizeCheck.rows.length === 0) {
            throw new Error('Batch or size not found');
        }

        // Verify stage sequences (backward only)
        const stageCheck = await client.query(
            `SELECT fs.sequence as from_seq, ts.sequence as to_seq
       FROM stages fs, stages ts
       WHERE fs.id = $1 AND ts.id = $2`,
            [from_stage_id, to_stage_id]
        );

        if (stageCheck.rows.length === 0) {
            throw new Error('Invalid stage IDs');
        }

        const { from_seq, to_seq } = stageCheck.rows[0];

        if (to_seq >= from_seq) {
            throw new Error('Rework can only go to stages with lower sequence numbers');
        }

        // Validate rework quantity
        if (rework_qty <= 0) {
            throw new Error('Rework quantity must be greater than 0');
        }

        // Check available quantity in from_stage for this SIZE
        const availableResult = await client.query(
            `SELECT 
        COALESCE(SUM(CASE WHEN to_stage_id = $2 AND movement_type = 'FORWARD' THEN assign_qty ELSE 0 END), 0) +
        COALESCE(SUM(CASE WHEN to_stage_id = $2 AND movement_type = 'REWORK' THEN rework_qty ELSE 0 END), 0) -
        COALESCE(SUM(CASE WHEN from_stage_id = $2 AND movement_type = 'FORWARD' THEN (good_qty + damage_qty) ELSE 0 END), 0) -
        COALESCE(SUM(CASE WHEN from_stage_id = $2 AND movement_type = 'REWORK' THEN rework_qty ELSE 0 END), 0)
        as available
       FROM stage_movements
       WHERE batch_id = $1 AND size = $3`,
            [batch_id, from_stage_id, size]
        );

        const available = parseInt(availableResult.rows[0].available);

        if (rework_qty > available) {
            throw new Error(`Insufficient quantity available for size ${size}. Available: ${available}, Requested: ${rework_qty}`);
        }

        // Insert rework movement
        const result = await client.query(
            `INSERT INTO stage_movements 
       (batch_id, size, movement_type, from_stage_id, to_stage_id, rework_qty, cause_stage_id, remarks)
       VALUES ($1, $2, 'REWORK', $3, $4, $5, $6, $7)
       RETURNING *`,
            [batch_id, size, from_stage_id, to_stage_id, rework_qty, cause_stage_id, remarks]
        );

        await client.query('COMMIT');
        res.status(201).json(result.rows[0]);

    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error creating rework movement:', error);
        res.status(400).json({ error: error.message });
    } finally {
        client.release();
    }
});

// GET all movements for a batch
router.get('/batch/:batchId', async (req, res) => {
    try {
        const { batchId } = req.params;

        const result = await pool.query(
            `SELECT 
        sm.*,
        fs.name as from_stage_name,
        ts.name as to_stage_name,
        cs.name as cause_stage_name
       FROM stage_movements sm
       LEFT JOIN stages fs ON sm.from_stage_id = fs.id
       JOIN stages ts ON sm.to_stage_id = ts.id
       LEFT JOIN stages cs ON sm.cause_stage_id = cs.id
       WHERE sm.batch_id = $1
       ORDER BY sm.created_at DESC`,
            [batchId]
        );

        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching movements:', error);
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
