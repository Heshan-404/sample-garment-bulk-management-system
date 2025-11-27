const express = require('express');
const router = express.Router();
const pool = require('../db/config');

// GET all stages
router.get('/', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM stages ORDER BY sequence');
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching stages:', error);
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
