'use strict';

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const config = require('./config/env');
const models = require('./models');
const store = require('./store');

async function seedDatabase() {
  if (!config.mongodbUri) {
    await store.ensureDemoSeed();
    console.log('Demo-memory seed is ready.');
    console.log('Demo login: demo@dfoptimize.local / Demo@12345');
    return;
  }
  await mongoose.connect(config.mongodbUri, { maxPoolSize: 5 });
  const demoEmail = 'demo@dfoptimize.local';
  let demoUser = await models.User.findOne({ email: demoEmail });
  if (!demoUser) {
    demoUser = await models.User.create({
      name: 'Demo Manager', email: demoEmail,
      passwordHash: await bcrypt.hash('Demo@12345', 12), role: 'admin',
    });
  }
  let demoSite = await models.Site.findOne({ ownerId: demoUser._id, url: { $in: ['https://demo-wordpress.example.com/', 'https://df-portfolio.onrender.com/'] } });
  if (!demoSite) {
    demoSite = await models.Site.create({
      ownerId: demoUser._id, name: 'Demo WordPress Website', url: 'https://demo-wordpress.example.com/',
      platform: 'WordPress', connectionStatus: 'demo',
      inventory: { wordpressVersion: '6.8', phpVersion: '8.3', theme: 'Astra', activePlugins: 12, inactivePlugins: 3, databaseSizeMb: 86 },
    });
  }
  if (demoSite.url !== 'https://demo-wordpress.example.com/') {
    demoSite.name = 'Demo WordPress Website';
    demoSite.url = 'https://demo-wordpress.example.com/';
    demoSite.platform = 'WordPress';
    await demoSite.save();
  }
  console.log('Seed completed without duplicating existing demo records.');
  console.log('Demo login: demo@dfoptimize.local / Demo@12345');
  await mongoose.disconnect();
}

seedDatabase().catch(async (error) => {
  console.error('Seed failed:', error.message);
  await mongoose.disconnect();
  process.exit(1);
});
