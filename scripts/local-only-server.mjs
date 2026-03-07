import { createServer } from 'node:http';
import dns from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import next from 'next';

const port = Number.parseInt(process.env.PORT ?? '3000', 10);
const hostname = process.env.HOST ?? '0.0.0.0';
const allowDockerGateway = process.env.LOCAL_ONLY_ALLOW_DOCKER_GATEWAY !== 'false';
const debugLocalOnly = process.env.LOCAL_ONLY_DEBUG === 'true';

if (!Number.isFinite(port) || port <= 0) {
  throw new Error('Invalid PORT value');
}

const localOnlyAllowedRules = new Set();
const localOnlyAllowList = new BlockList();

function normalizeIp(value) {
  if (!value) {
    return '';
  }

  return value.replace(/%.+$/, '');
}

function addAllowedAddress(value) {
  const address = normalizeIp(value);
  const family = isIP(address);

  if (family === 4) {
    localOnlyAllowList.addAddress(address, 'ipv4');
    localOnlyAllowedRules.add(address);
    return;
  }

  if (family === 6) {
    localOnlyAllowList.addAddress(address, 'ipv6');
    localOnlyAllowedRules.add(address);
    return;
  }

  console.warn('Ignoring invalid allow-list IP entry', { value: address });
}

function addAllowedSubnet(network, prefixLength) {
  const normalizedNetwork = normalizeIp(network);
  const family = isIP(normalizedNetwork);

  if (family === 0) {
    console.warn('Ignoring invalid allow-list CIDR network', { value: network });
    return;
  }

  const maxPrefix = family === 4 ? 32 : 128;

  if (!Number.isInteger(prefixLength) || prefixLength < 0 || prefixLength > maxPrefix) {
    console.warn('Ignoring invalid allow-list CIDR prefix', {
      value: `${normalizedNetwork}/${String(prefixLength)}`,
      maxPrefix,
    });
    return;
  }

  localOnlyAllowList.addSubnet(normalizedNetwork, prefixLength, family === 4 ? 'ipv4' : 'ipv6');
  localOnlyAllowedRules.add(`${normalizedNetwork}/${String(prefixLength)}`);
}

function addConfiguredAllowEntry(value) {
  const entry = normalizeIp(value);

  if (!entry) {
    return;
  }

  if (!entry.includes('/')) {
    addAllowedAddress(entry);
    return;
  }

  const [network, prefix, extra] = entry.split('/');

  if (!network || !prefix || extra !== undefined) {
    console.warn('Ignoring invalid allow-list entry', { value: entry });
    return;
  }

  const parsedPrefix = Number.parseInt(prefix, 10);

  if (String(parsedPrefix) !== prefix) {
    console.warn('Ignoring invalid allow-list CIDR prefix', { value: entry });
    return;
  }

  addAllowedSubnet(network, parsedPrefix);
}

addAllowedAddress('127.0.0.1');
addAllowedAddress('::1');
addAllowedAddress('::ffff:127.0.0.1');

const configuredAllowList = (process.env.LOCAL_ONLY_ALLOWED_IPS ?? '')
  .split(',')
  .map((value) => value.trim())
  .filter((value) => value.length > 0);

for (const value of configuredAllowList) {
  addConfiguredAllowEntry(value);
}

if (allowDockerGateway) {
  addAllowedAddress('172.17.0.1');
  addAllowedAddress('::ffff:172.17.0.1');

  const result = await dns.lookup('host.docker.internal').catch(() => null);

  if (result) {
    addAllowedAddress(result.address);
    addAllowedAddress(`::ffff:${result.address}`);
  }
}

function isAllowedRemoteAddress(value) {
  const address = normalizeIp(value);

  if (!address) {
    return false;
  }

  const candidates = address.startsWith('::ffff:') ? [address, address.slice(7)] : [address];

  for (const candidate of candidates) {
    const family = isIP(candidate);

    if (family === 4 && localOnlyAllowList.check(candidate, 'ipv4')) {
      return true;
    }

    if (family === 6 && localOnlyAllowList.check(candidate, 'ipv6')) {
      return true;
    }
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
  allowedRules: Array.from(localOnlyAllowedRules),
});

server.listen(port, hostname);
