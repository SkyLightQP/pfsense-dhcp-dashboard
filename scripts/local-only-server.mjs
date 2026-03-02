import { createServer } from 'node:http';
import dns from 'node:dns/promises';
import next from 'next';

const port = Number.parseInt(process.env.PORT ?? '3000', 10);
const hostname = process.env.HOST ?? '0.0.0.0';
const allowDockerGateway = process.env.LOCAL_ONLY_ALLOW_DOCKER_GATEWAY !== 'false';
const debugLocalOnly = process.env.LOCAL_ONLY_DEBUG === 'true';

if (!Number.isFinite(port) || port <= 0) {
  throw new Error('Invalid PORT value');
}

const localOnlyAllowedIps = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

const configuredAllowList = (process.env.LOCAL_ONLY_ALLOWED_IPS ?? '')
  .split(',')
  .map((value) => value.trim())
  .filter((value) => value.length > 0);

for (const value of configuredAllowList) {
  localOnlyAllowedIps.add(value);
}

if (allowDockerGateway) {
  localOnlyAllowedIps.add('172.17.0.1');
  localOnlyAllowedIps.add('::ffff:172.17.0.1');

  const result = await dns.lookup('host.docker.internal').catch(() => null);

  if (result) {
    localOnlyAllowedIps.add(result.address);
    localOnlyAllowedIps.add(`::ffff:${result.address}`);
  }
}

function normalizeIp(value) {
  if (!value) {
    return '';
  }

  return value.replace(/%.+$/, '');
}

function isAllowedRemoteAddress(value) {
  const address = normalizeIp(value);

  if (localOnlyAllowedIps.has(address)) {
    return true;
  }

  if (address.startsWith('::ffff:')) {
    return localOnlyAllowedIps.has(address.slice(7));
  }

  return false;
}

const app = next({
  dev: false,
  hostname,
  port,
});

await app.prepare();

const handler = app.getRequestHandler();

const server = createServer((req, res) => {
  const remoteAddress = req.socket.remoteAddress ?? '';
  const normalizedAddress = normalizeIp(remoteAddress);

  if (debugLocalOnly) {
    console.log('Incoming request', {
      method: req.method,
      url: req.url,
      remoteAddress,
      normalizedAddress,
    });
  }

  if (!isAllowedRemoteAddress(remoteAddress)) {
    console.warn('Blocked non-local request', {
      method: req.method,
      url: req.url,
      remoteAddress,
      normalizedAddress,
    });

    res.statusCode = 403;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Local access only' }));
    return;
  }

  handler(req, res).catch((error) => {
    console.error('Next handler error', {
      method: req.method,
      url: req.url,
      remoteAddress,
      error: error instanceof Error ? { message: error.message, stack: error.stack } : String(error),
    });

    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown server error' }));
  });
});

console.log('Local-only server started', {
  hostname,
  port,
  allowDockerGateway,
  allowedIps: Array.from(localOnlyAllowedIps),
});

server.listen(port, hostname);
