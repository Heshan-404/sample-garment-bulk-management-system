const express = require('express');
const router = express.Router();
const pool = require('../db/config');

// GET all batches
router.get('/', async (req, res) => {
    try {
        const result = await pool.query(`
      SELECT 
        b.*,
        COUNT(DISTINCT bs.size) as size_count,
        SUM(bs.initial_qty) as total_initial_qty,
        STRING_AGG(DISTINCT bs.size, ', ' ORDER BY bs.size) as sizes
      FROM batches b
      LEFT JOIN batch_sizes bs ON b.id = bs.batch_id
      GROUP BY b.id
      ORDER BY b.created_at DESC
    `);
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching batches:', error);
        res.status(500).json({ error: error.message });
    }
});

// GET single batch with sizes
router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;

        const batchResult = await pool.query('SELECT * FROM batches WHERE id = $1', [id]);
        if (batchResult.rows.length === 0) {
            return res.status(404).json({ error: 'Batch not found' });
        }

        const sizesResult = await pool.query(
            'SELECT * FROM batch_sizes WHERE batch_id = $1 ORDER BY size',
            [id]
        );

        res.json({
            ...batchResult.rows[0],
            sizes: sizesResult.rows
        });
    } catch (error) {
        console.error('Error fetching batch:', error);
        res.status(500).json({ error: error.message });
    }
});

// CREATE new batch with multiple sizes
router.post('/', async (req, res) => {
    const client = await pool.connect();

    try {
        const { batch_no, style, color, sizes } = req.body;

        if (!batch_no || !style || !color || !sizes || !Array.isArray(sizes) || sizes.length === 0) {
            return res.status(400).json({ error: 'batch_no, style, color, and sizes array are required' });
        }

        for (const sizeData of sizes) {
            if (!sizeData.size || !sizeData.initial_qty || sizeData.initial_qty <= 0) {
                return res.status(400).json({ error: 'Each size must have size name and initial_qty > 0' });
            }
        }

        await client.query('BEGIN');

        const batchResult = await client.query(
            `INSERT INTO batches (batch_no, style, color)
       VALUES ($1, $2, $3)
       RETURNING *`,
            [batch_no, style, color]
        );

        const batchId = batchResult.rows[0].id;

        const sizeInserts = sizes.map(s =>
            client.query(
                'INSERT INTO batch_sizes (batch_id, size, initial_qty) VALUES ($1, $2, $3)',
                [batchId, s.size, s.initial_qty]
            )
        );

        await Promise.all(sizeInserts);

        await client.query('COMMIT');

        const createdSizes = await client.query(
            'SELECT * FROM batch_sizes WHERE batch_id = $1',
            [batchId]
        );

        res.status(201).json({
            ...batchResult.rows[0],
            sizes: createdSizes.rows
        });

    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error creating batch:', error);

        if (error.code === '23505') {
            return res.status(400).json({ error: 'Batch number already exists' });
        }

        res.status(500).json({ error: error.message });
    } finally {
        client.release();
    }
});

// GET batch summary with COMPLETE REWORK TRACKING
router.get('/:id/summary', async (req, res) => {
    try {
        const { id } = req.params;

        const batchResult = await pool.query('SELECT * FROM batches WHERE id = $1', [id]);

        if (batchResult.rows.length === 0) {
            return res.status(404).json({ error: 'Batch not found' });
        }

        const batch = batchResult.rows[0];

        const sizesResult = await pool.query(
            'SELECT * FROM batch_sizes WHERE batch_id = $1 ORDER BY size',
            [id]
        );

        const stagesResult = await pool.query('SELECT * FROM stages ORDER BY sequence');
        const stages = stagesResult.rows;

        // Calculate quantities for each stage and size with FULL rework tracking
        const stageSummaries = await Promise.all(
            stages.map(async (stage) => {
                const sizeSummaries = await Promise.all(
                    sizesResult.rows.map(async (sizeData) => {
                        const size = sizeData.size;

                        // REGULAR FLOW
                        // Assigned: Direct assigns + Regular Transfers IN
                        const assignedDirect = await pool.query(
                            `SELECT COALESCE(SUM(assign_qty), 0) as total
                             FROM stage_transactions
                             WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'ASSIGN'`,
                            [id, size, stage.id]
                        );

                        const transferredIn = await pool.query(
                            `SELECT COALESCE(SUM(transfer_qty), 0) as total
                             FROM stage_transactions
                             WHERE batch_id = $1 AND size = $2 AND to_stage_id = $3 AND transaction_type = 'TRANSFER'`,
                            [id, size, stage.id]
                        );

                        const assignedQty = parseInt(assignedDirect.rows[0].total) + parseInt(transferredIn.rows[0].total);

                        // Regular Finished
                        const finished = await pool.query(
                            `SELECT COALESCE(SUM(finished_qty), 0) as total
               FROM stage_transactions
               WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'COMPLETION'`,
                            [id, size, stage.id]
                        );

                        // Damage
                        const damage = await pool.query(
                            `SELECT COALESCE(SUM(damage_qty), 0) as total
               FROM stage_transactions
               WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'COMPLETION'`,
                            [id, size, stage.id]
                        );

                        // Regular Transferred OUT
                        const transferred = await pool.query(
                            `SELECT COALESCE(SUM(transfer_qty), 0) as total
               FROM stage_transactions
               WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'TRANSFER'`,
                            [id, size, stage.id]
                        );

                        // Sent to Rework (OUT from regular flow)
                        const sentToRework = await pool.query(
                            `SELECT COALESCE(SUM(rework_qty), 0) as total
               FROM stage_transactions
               WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'REWORK'`,
                            [id, size, stage.id]
                        );

                        // REWORK FLOW (Separate tracking!)
                        // Rework Received (IN to this stage)
                        const reworkFromRework = await pool.query(
                            `SELECT COALESCE(SUM(rework_qty), 0) as total
                             FROM stage_transactions
                             WHERE batch_id = $1 AND size = $2 AND rework_to_stage_id = $3 AND transaction_type = 'REWORK'`,
                            [id, size, stage.id]
                        );

                        const reworkFromTransfer = await pool.query(
                            `SELECT COALESCE(SUM(rework_transfer_qty), 0) as total
                             FROM stage_transactions
                             WHERE batch_id = $1 AND size = $2 AND rework_transfer_to_stage_id = $3 
                             AND transaction_type = 'REWORK_TRANSFER' 
                             AND (convert_to_normal_flow = FALSE OR convert_to_normal_flow IS NULL)`,
                            [id, size, stage.id]
                        );

                        const reworkReceivedQty = parseInt(reworkFromRework.rows[0].total) + parseInt(reworkFromTransfer.rows[0].total);

                        // Rework Finished
                        const reworkFinished = await pool.query(
                            `SELECT COALESCE(SUM(rework_finished_qty), 0) as total
               FROM stage_transactions
               WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'REWORK_COMPLETION'`,
                            [id, size, stage.id]
                        );

                        // Rework Damage
                        const reworkDamage = await pool.query(
                            `SELECT COALESCE(SUM(rework_damage_qty), 0) as total
               FROM stage_transactions
               WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'REWORK_COMPLETION'`,
                            [id, size, stage.id]
                        );

                        // Rework Transferred OUT
                        const reworkTransferred = await pool.query(
                            `SELECT COALESCE(SUM(rework_transfer_qty), 0) as total
               FROM stage_transactions
               WHERE batch_id = $1 AND size = $2 AND stage_id = $3 AND transaction_type = 'REWORK_TRANSFER'`,
                            [id, size, stage.id]
                        );


                        const finishedQty = parseInt(finished.rows[0].total);
                        const damageQty = parseInt(damage.rows[0].total);
                        const transferredQty = parseInt(transferred.rows[0].total);
                        const sentToReworkQty = parseInt(sentToRework.rows[0].total);


                        const reworkFinishedQty = parseInt(reworkFinished.rows[0].total);
                        const reworkDamageQty = parseInt(reworkDamage.rows[0].total);
                        const reworkTransferredQty = parseInt(reworkTransferred.rows[0].total);

                        // Calculations
                        const pendingQty = assignedQty - finishedQty - damageQty;
                        const availableToTransfer = finishedQty - transferredQty - sentToReworkQty;

                        const reworkPendingQty = reworkReceivedQty - reworkFinishedQty - reworkDamageQty;
                        const reworkAvailableToTransfer = reworkFinishedQty - reworkTransferredQty;

                        return {
                            size,
                            // NO initial_qty here! Only in batch_sizes
                            // REGULAR FLOW
                            assigned_qty: assignedQty,
                            pending_qty: pendingQty,
                            finished_qty: finishedQty,
                            damage_qty: damageQty,
                            available_to_transfer: availableToTransfer,
                            transferred_qty: transferredQty,
                            sent_to_rework_qty: sentToReworkQty,
                            // REWORK FLOW (Separate!)
                            rework_received_qty: reworkReceivedQty,
                            rework_pending_qty: reworkPendingQty,
                            rework_finished_qty: reworkFinishedQty,
                            rework_damage_qty: reworkDamageQty,
                            rework_available_to_transfer: reworkAvailableToTransfer,
                            rework_transferred_qty: reworkTransferredQty
                        };
                    })
                );

                return {
                    stage_id: stage.id,
                    stage_name: stage.name,
                    sequence: stage.sequence,
                    sizes: sizeSummaries
                };
            })
        );

        // Get transaction history
        const historyResult = await pool.query(
            `SELECT 
        st.*,
        s.name as stage_name,
        ts.name as to_stage_name,
        rts.name as rework_to_stage_name,
        rtts.name as rework_transfer_to_stage_name,
        cs.name as cause_stage_name
       FROM stage_transactions st
       JOIN stages s ON st.stage_id = s.id
       LEFT JOIN stages ts ON st.to_stage_id = ts.id
       LEFT JOIN stages rts ON st.rework_to_stage_id = rts.id
       LEFT JOIN stages rtts ON st.rework_transfer_to_stage_id = rtts.id
       LEFT JOIN stages cs ON st.cause_stage_id = cs.id
       WHERE st.batch_id = $1
       ORDER BY st.created_at DESC`,
            [id]
        );

        res.json({
            batch: {
                ...batch,
                sizes: sizesResult.rows
            },
            stage_summaries: stageSummaries,
            transaction_history: historyResult.rows
        });
    } catch (error) {
        console.error('Error fetching batch summary:', error);
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
