'use strict';

const mongoose = require('mongoose');
const config = require('./config/env');
const createApplication = require('./app');
const store = require('./store');

async function startServer() {
  if (config.mongodbUri) {
    mongoose.set('strictQuery', true);
    await mongoose.connect(config.mongodbUri, { maxPoolSize: 10, serverSelectionTimeoutMS: 10000 });
    console.log('DF Optimize database connected.');
  } else {
    await store.ensureDemoSeed();
    console.log('DF Optimize is running in demo-memory mode. Set MONGODB_URI for persistent production data.');
  }
  const application = createApplication();
  const server = application.listen(config.port, () => {
    console.log(`DF Optimize API listening on port ${config.port}.`);
  });
  const shutdown = async () => {
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((error) => {
  console.error('DF Optimize API failed to start:', error.message);
  process.exit(1);
});
