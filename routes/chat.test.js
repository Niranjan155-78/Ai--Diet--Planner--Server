const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const express = require('express');
const { test } = require('node:test');

delete process.env.OPENAI_API_KEY;
const chatRoutes = require('./chat');

test('chat route uses the basic fallback when the OpenAI key is missing', async (t) => {
  const app = express();
  app.use(express.json());
  app.use(chatRoutes);

  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));
  await once(server, 'listening');

  const { port } = server.address();
  const response = await new Promise((resolve, reject) => {
    const request = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: '/',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => resolve({ statusCode: res.statusCode, body: JSON.parse(body) }));
      },
    );
    request.on('error', reject);
    request.end(JSON.stringify({ message: 'healthy diet' }));
  });

  assert.equal(response.statusCode, 200);
  assert.match(response.body.reply, /healthy diet/i);
});
