require('dotenv').config();
const bcrypt = require('bcrypt');
const pool = require('./db');

(async () => {
  const hash = await bcrypt.hash('proxima123', 10);
  await pool.query(
    `update salon_settings
     set salon_name = 'Proxima', password_hash = $1, must_change_password = true
     where id = (select min(id) from salon_settings)`,
    [hash]
  );
  console.log('Done: salon = Proxima, password set');
  process.exit(0);
})();