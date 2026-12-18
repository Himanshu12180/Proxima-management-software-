require('dotenv').config();
const { Pool, types } = require('pg');

// DATE ne JS Date na badle 'YYYY-MM-DD' text tarike vancho
types.setTypeParser(1082, (v) => v);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

pool.on('error', (error) => {
  console.error('Database pool idle client error:', error.message);
});

module.exports = pool;