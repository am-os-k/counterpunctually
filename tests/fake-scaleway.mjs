// Stands in for Scaleway in the tests: a storage bucket, an email service, and the front door of the function.

import { createServer } from 'node:http';

const listen = (server) => new Promise((done) => server.listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${server.address().port}`)));
const bodyOf = async (request) => { let text = ''; for await (const part of request) text += part; return text; };

export async function startFakes(origins) {
  const files = new Map();
  const mails = [];
  const bucket = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://x');
    const name = decodeURIComponent(url.pathname).replace('/test-bucket/', '');
    const body = await bodyOf(request);
    if (!request.headers.authorization?.startsWith('AWS4-HMAC-SHA256')) return response.writeHead(403).end();
    if (url.searchParams.has('list-type')) {
      const from = url.searchParams.get('start-after') ?? '';
      const names = [...files.keys()].filter((n) => n.startsWith(url.searchParams.get('prefix')) && n > from).sort();
      return response.end(names.slice(0, Number(url.searchParams.get('max-keys'))).map((n) => `<Key>${n}</Key>`).join(''));
    }
    if (request.method === 'PUT') files.set(name, body);
    if (request.method === 'DELETE') files.delete(name);
    if (request.method === 'GET' && !files.has(name)) return response.writeHead(404).end('<Code>NoSuchKey</Code>');
    return response.end(request.method === 'GET' ? files.get(name) : '');
  });
  const post = createServer(async (request, response) => { mails.push(JSON.parse(await bodyOf(request))); response.end('{}'); });
  Object.assign(process.env, {
    S3_BUCKET: 'test-bucket', S3_ACCESS_KEY: 'a', S3_SECRET_KEY: 'b', S3_ENDPOINT: await listen(bucket), ALLOWED_ORIGINS: origins,
    DAILY_KEY: 'secret', TEM_SECRET_KEY: 'c', TEM_PROJECT_ID: 'd', MAIL_FROM: 'from@example.org', MAIL_TO: 'to@example.org', TEM_URL: await listen(post),
  });
  const { handle } = await import('../server/handler.js');
  const door = createServer(async (request, response) => {
    const answer = await handle({ httpMethod: request.method, headers: request.headers, body: await bodyOf(request) });
    response.writeHead(answer.statusCode, answer.headers).end(answer.body);
  });
  const address = await listen(door);
  return { files, mails, handle, address, stop: () => [bucket, post, door].forEach((s) => { s.close(); s.closeAllConnections(); }) };
}
