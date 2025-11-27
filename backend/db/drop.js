const pool = require('./config');

const dropAllTables = async () => {
    const client = await pool.connect();

    try {
        console.log('🗑️  Dropping all tables...');

        await client.query('DROP TABLE IF EXISTS stage_transactions CASCADE');
        await client.query('DROP TABLE IF EXISTS stage_movements CASCADE');
        await client.query('DROP TABLE IF EXISTS batch_sizes CASCADE');
        await client.query('DROP TABLE IF EXISTS batches CASCADE');
        await client.query('DROP TABLE IF EXISTS stages CASCADE');

        console.log('✅ All tables dropped successfully');

    } catch (error) {
        console.error('❌ Error dropping tables:', error);
        throw error;
    } finally {
        client.release();
        pool.end();
    }
};

dropAllTables();
