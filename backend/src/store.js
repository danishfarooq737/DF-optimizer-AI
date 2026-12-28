'use strict';

const crypto = require('crypto');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const models = require('./models');

const memoryCollections = { users: [], sites: [], scans: [], jobs: [] };
let demoSeedPromise = null;

function databaseConnected() {
  return mongoose.connection.readyState === 1;
}

function createId() {
  return crypto.randomUUID();
}

function normalizeRecord(record) {
  if (!record) return null;
  const plainRecord = typeof record.toObject === 'function' ? record.toObject() : { ...record };
  plainRecord.id = String(plainRecord._id || plainRecord.id);
  delete plainRecord._id;
  delete plainRecord.__v;
  if (plainRecord.ownerId) plainRecord.ownerId = String(plainRecord.ownerId);
  if (plainRecord.siteId) plainRecord.siteId = String(plainRecord.siteId);
  if (plainRecord.scanId) plainRecord.scanId = String(plainRecord.scanId);
  return plainRecord;
}

async function ensureDemoSeed() {
  if (databaseConnected() || demoSeedPromise) return demoSeedPromise;
  demoSeedPromise = (async () => {
    const demoPasswordHash = await bcrypt.hash('Demo@12345', 12);
    const demoUser = {
      id: 'demo-user', name: 'Demo Manager', email: 'demo@dfoptimize.local',
      passwordHash: demoPasswordHash, role: 'admin', createdAt: new Date().toISOString(),
    };
    const demoSite = {
      id: 'demo-site', ownerId: demoUser.id, name: 'Demo WordPress Website', url: 'https://demo-wordpress.example.com/',
      platform: 'WordPress', connectionStatus: 'demo',
      inventory: { wordpressVersion: '6.8', phpVersion: '8.3', theme: 'Astra', activePlugins: 12, inactivePlugins: 3, databaseSizeMb: 86 },
      createdAt: new Date().toISOString(),
    };
    memoryCollections.users.push(demoUser);
    memoryCollections.sites.push(demoSite);
  })();
  return demoSeedPromise;
}

async function findUserByEmail(email) {
  await ensureDemoSeed();
  if (databaseConnected()) return normalizeRecord(await models.User.findOne({ email }).select('+passwordHash'));
  return normalizeRecord(memoryCollections.users.find((userRecord) => userRecord.email === email));
}

async function findUserById(userId) {
  await ensureDemoSeed();
  if (databaseConnected()) {
    if (!mongoose.isValidObjectId(userId)) return null;
    return normalizeRecord(await models.User.findById(userId));
  }
  return normalizeRecord(memoryCollections.users.find((userRecord) => userRecord.id === userId));
}

async function createUser(userData) {
  await ensureDemoSeed();
  if (databaseConnected()) return normalizeRecord(await models.User.create(userData));
  const userRecord = { id: createId(), ...userData, createdAt: new Date().toISOString() };
  memoryCollections.users.push(userRecord);
  return normalizeRecord(userRecord);
}

async function createRecord(collectionName, modelName, recordData) {
  await ensureDemoSeed();
  if (databaseConnected()) return normalizeRecord(await models[modelName].create(recordData));
  const record = { id: createId(), ...recordData, createdAt: new Date().toISOString() };
  memoryCollections[collectionName].unshift(record);
  return normalizeRecord(record);
}

async function listOwnedRecords(collectionName, modelName, ownerId) {
  await ensureDemoSeed();
  if (databaseConnected()) {
    const records = await models[modelName].find({ ownerId }).sort({ createdAt: -1 }).limit(50).lean();
    return records.map(normalizeRecord);
  }
  return memoryCollections[collectionName].filter((record) => record.ownerId === ownerId).map(normalizeRecord);
}

async function findOwnedRecord(collectionName, modelName, recordId, ownerId) {
  await ensureDemoSeed();
  if (databaseConnected()) {
    if (!mongoose.isValidObjectId(recordId)) return null;
    return normalizeRecord(await models[modelName].findOne({ _id: recordId, ownerId }));
  }
  return normalizeRecord(memoryCollections[collectionName].find((record) => record.id === recordId && record.ownerId === ownerId));
}

async function updateOwnedRecord(collectionName, modelName, recordId, ownerId, updateData) {
  await ensureDemoSeed();
  if (databaseConnected()) {
    if (!mongoose.isValidObjectId(recordId)) return null;
    return normalizeRecord(await models[modelName].findOneAndUpdate(
      { _id: recordId, ownerId }, updateData, { new: true, runValidators: true },
    ));
  }
  const record = memoryCollections[collectionName].find((item) => item.id === recordId && item.ownerId === ownerId);
  if (!record) return null;
  Object.assign(record, updateData, { updatedAt: new Date().toISOString() });
  return normalizeRecord(record);
}

async function findSiteByTokenHash(siteTokenHash) {
  await ensureDemoSeed();
  if (databaseConnected()) {
    return normalizeRecord(await models.Site.findOne({ siteTokenHash }).select('+siteTokenHash'));
  }
  return normalizeRecord(memoryCollections.sites.find((site) => site.siteTokenHash === siteTokenHash));
}

async function listJobsForSite(siteId) {
  await ensureDemoSeed();
  if (databaseConnected()) {
    if (!mongoose.isValidObjectId(siteId)) return [];
    const records = await models.OptimizationJob.find({ siteId }).sort({ createdAt: 1 }).limit(20).lean();
    return records.map(normalizeRecord);
  }
  return memoryCollections.jobs.filter((job) => job.siteId === siteId).map(normalizeRecord);
}

module.exports = {
  findSiteByTokenHash, listJobsForSite,
  databaseConnected, ensureDemoSeed, findUserByEmail, findUserById, createUser,
  createSite: (data) => createRecord('sites', 'Site', data),
  listSites: (ownerId) => listOwnedRecords('sites', 'Site', ownerId),
  findSite: (id, ownerId) => findOwnedRecord('sites', 'Site', id, ownerId),
  updateSite: (id, ownerId, data) => updateOwnedRecord('sites', 'Site', id, ownerId, data),
  createScan: (data) => createRecord('scans', 'Scan', data),
  listScans: (ownerId) => listOwnedRecords('scans', 'Scan', ownerId),
  findScan: (id, ownerId) => findOwnedRecord('scans', 'Scan', id, ownerId),
  createJob: (data) => createRecord('jobs', 'OptimizationJob', data),
  listJobs: (ownerId) => listOwnedRecords('jobs', 'OptimizationJob', ownerId),
  findJob: (id, ownerId) => findOwnedRecord('jobs', 'OptimizationJob', id, ownerId),
  updateJob: (id, ownerId, data) => updateOwnedRecord('jobs', 'OptimizationJob', id, ownerId, data),
};
