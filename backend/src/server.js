require('dotenv').config();
const config = require('./config');
const { initDb } = require('./db');
const { createApp } = require('./app');
const { ensureDemoCase } = require('./services/demoSeedService');

async function start() {
  const db = initDb();
  await ensureDemoCase(db);

  const app = createApp();
  app.listen(config.port, () => {
    console.log(`Namma Evidence API listening on port ${config.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start Namma Evidence API:', err.message);
  process.exit(1);
});
