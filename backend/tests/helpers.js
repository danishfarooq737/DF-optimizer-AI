'use strict';

process.env.NODE_ENV = 'test';
const createApplication = require('../src/app');

async function startTestServer() {
  const server = createApplication().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

function cookieHeaderFromResponse(response) {
  const setCookieHeaders = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
  return setCookieHeaders.map((cookieValue) => cookieValue.split(';')[0]).join('; ');
}

module.exports = { startTestServer, cookieHeaderFromResponse };
