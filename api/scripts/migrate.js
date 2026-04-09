const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config();

const { pool } = require('../src/config/db');

async function main() {
  const sqlPath = path.join(__dirname, '..', 'sql', '001_init.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  try {
    await pool.query(sql);
    console.log('Migrations applied:', sqlPath);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

