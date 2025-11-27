const pool = require('./config');

const createTables = async () => {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // Create batches table
        await client.query(`
      CREATE TABLE IF NOT EXISTS batches (
        id SERIAL PRIMARY KEY,
        batch_no VARCHAR(100) UNIQUE NOT NULL,
        style VARCHAR(100) NOT NULL,
        color VARCHAR(50) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

        // Create batch_sizes table (only place with initial_qty)
        await client.query(`
      CREATE TABLE IF NOT EXISTS batch_sizes (
        id SERIAL PRIMARY KEY,
        batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
        size VARCHAR(20) NOT NULL,
        initial_qty INTEGER NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(batch_id, size)
      );
    `);

        // Create stages table
        await client.query(`
      CREATE TABLE IF NOT EXISTS stages (
        id SERIAL PRIMARY KEY,
        name VARCHAR(50) UNIQUE NOT NULL,
        sequence INTEGER UNIQUE NOT NULL
      );
    `);

        // Insert default stages
        await client.query(`
      INSERT INTO stages (name, sequence) VALUES
        ('Cutting', 1),
        ('Sewing', 2),
        ('Button', 3),
        ('Iron', 4),
        ('Finish', 5)
      ON CONFLICT (name) DO NOTHING;
    `);

        // Create stage_transactions table with ALL new features
        await client.query(`
      CREATE TABLE IF NOT EXISTS stage_transactions (
        id SERIAL PRIMARY KEY,
        batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
        size VARCHAR(20) NOT NULL,
        transaction_type VARCHAR(30) NOT NULL CHECK (transaction_type IN (
          'ASSIGN', 
          'COMPLETION', 
          'TRANSFER', 
          'REWORK', 
          'REWORK_COMPLETION',
          'REWORK_TRANSFER'
        )),
        stage_id INTEGER NOT NULL REFERENCES stages(id),
        
        -- ASSIGN: Initial assignment to stage
        assign_qty INTEGER,
        
        -- COMPLETION: Recording finished/damage at current stage (stays at stage)
        finished_qty INTEGER,
        damage_qty INTEGER,
        
        -- TRANSFER: Moving finished items to next sequential stage
        transfer_qty INTEGER,
        to_stage_id INTEGER REFERENCES stages(id),
        
        -- REWORK: Sending items back to earlier stage (creates rework_pending)
        rework_qty INTEGER,
        rework_to_stage_id INTEGER REFERENCES stages(id),
        cause_stage_id INTEGER REFERENCES stages(id),
        rework_from_damage BOOLEAN DEFAULT FALSE,
        
        -- REWORK_COMPLETION: Completing rework items (separate from regular)
        rework_finished_qty INTEGER,
        rework_damage_qty INTEGER,
        
        -- REWORK_TRANSFER: Moving finished rework items (can go to ANY stage!)
        rework_transfer_qty INTEGER,
        rework_transfer_to_stage_id INTEGER REFERENCES stages(id),
        convert_to_normal_flow BOOLEAN DEFAULT FALSE,
        
        remarks TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

        await client.query('COMMIT');
        console.log('✅ Database tables created successfully');
        console.log('✅ Default stages inserted');
        console.log('✅ Multi-size support enabled');
        console.log('✅ Full rework tracking system enabled');
        console.log('✅ Rework from damage support added');
        console.log('✅ Rework to normal flow conversion enabled');

    } catch (error) {
        await client.query('ROLLBACK');
        console.error('❌ Error creating tables:', error);
        throw error;
    } finally {
        client.release();
        pool.end();
    }
};

createTables();
