const pool = require('./config');
const fs = require('fs');
const path = require('path');

const runSeed = async () => {
    const client = await pool.connect();

    try {
        console.log('🌱 Starting database seed...');

        const sqlContent = fs.readFileSync(path.join(__dirname, 'seed.sql'), 'utf8');

        // Split by semicolons and filter out comments/empty lines
        const statements = sqlContent
            .split(';')
            .map(s => s.trim())
            .filter(s => s.length > 0 && !s.startsWith('--'));

        for (const statement of statements) {
            await client.query(statement);
        }

        console.log('✅ Seed data inserted successfully');
        console.log('✅ Created 3 sample batches with multiple sizes');
        console.log('✅ Created sample movements for BATCH-001');

    } catch (error) {
        console.error('❌ Error seeding database:', error.message);
    } finally {
        client.release();
        pool.end();
    }
};

runSeed();
