'use strict';

const dns = require('dns').promises;
const net = require('net');

class HttpError extends Error {
  constructor(statusCode, publicMessage) {
    super(publicMessage);
    this.statusCode = statusCode;
    this.publicMessage = publicMessage;
  }
}

function cleanText(value, maximumLength = 300) {
  return String(value || '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maximumLength);
}

function removeMongoOperators(value) {
  if (Array.isArray(value)) return value.map(removeMongoOperators);
  if (!value || typeof value !== 'object') return value;
  const cleanedObject = {};
  for (const [keyName, nestedValue] of Object.entries(value)) {
    if (keyName.startsWith('$') || keyName.includes('.')) continue;
    cleanedObject[keyName] = removeMongoOperators(nestedValue);
  }
  return cleanedObject;
}

function isPrivateIpAddress(ipAddress) {
  if (net.isIPv4(ipAddress)) {
    const octets = ipAddress.split('.').map(Number);
    return octets[0] === 10 || octets[0] === 127 || octets[0] === 0 ||
      (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
      (octets[0] === 192 && octets[1] === 168) ||
      (octets[0] === 169 && octets[1] === 254) ||
      (octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127);
  }
  const normalizedAddress = ipAddress.toLowerCase();
  return normalizedAddress === '::1' || normalizedAddress.startsWith('fc') ||
    normalizedAddress.startsWith('fd') || normalizedAddress.startsWith('fe80:') ||
    normalizedAddress.startsWith('::ffff:127.') || normalizedAddress.startsWith('::ffff:10.') ||
    normalizedAddress.startsWith('::ffff:192.168.');
}

async function validatePublicUrl(rawUrl) {
  let parsedUrl;
  try {
    parsedUrl = new URL(String(rawUrl || '').trim());
  } catch {
    throw new HttpError(400, 'Please enter a valid public website URL.');
  }
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new HttpError(400, 'Only HTTP and HTTPS website URLs are allowed.');
  }
  if (parsedUrl.username || parsedUrl.password) {
    throw new HttpError(400, 'URLs containing credentials are not allowed.');
  }
  const hostname = parsedUrl.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new HttpError(400, 'Local and internal website URLs cannot be scanned.');
  }
  if (net.isIP(hostname) && isPrivateIpAddress(hostname)) {
    throw new HttpError(400, 'Private network addresses cannot be scanned.');
  }
  if (!net.isIP(hostname) && process.env.NODE_ENV !== 'test') {
    let resolvedAddresses;
    try {
      resolvedAddresses = await dns.lookup(hostname, { all: true });
    } catch {
      throw new HttpError(400, 'The website hostname could not be resolved.');
    }
    if (!resolvedAddresses.length || resolvedAddresses.some((record) => isPrivateIpAddress(record.address))) {
      throw new HttpError(400, 'The website resolves to a private network address.');
    }
  }
  parsedUrl.hash = '';
  return parsedUrl.toString();
}

async function fetchWithTimeout(url, options = {}, timeoutMilliseconds = 45000) {
  const abortController = new AbortController();
  const timeoutHandle = setTimeout(() => abortController.abort(), timeoutMilliseconds);
  try {
    return await fetch(url, { ...options, signal: abortController.signal, redirect: options.redirect || 'follow' });
  } finally {
    clearTimeout(timeoutHandle);
  }
}

module.exports = { HttpError, cleanText, removeMongoOperators, isPrivateIpAddress, validatePublicUrl, fetchWithTimeout };
