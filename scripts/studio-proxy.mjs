import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  buildUpstreamHeaders,
  collectTrustedHosts,
} from './lib/studio-proxy-headers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const remotionCliPath = path.join(
  projectRoot,
  'node_modules',
  '@remotion',
  'cli',
  'remotion-cli.js',
);

const LISTEN_HOST = '0.0.0.0';
const LISTEN_PORT = Number(process.env.DEFAULT_APP_PORT || 3000);
const UPSTREAM_HOST = '127.0.0.1';
const trustedHosts = collectTrustedHosts(process.env);

function findFreePort(host) {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, host, () => {
      const address = srv.address();
      const port = typeof address === 'object' && address ? address.port : 3001;
      srv.close(() => resolve(port));
    });
  });
}

function waitForPort(host, port, timeoutMs = 30000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tryConnect = () => {
      const socket = net.connect({ host, port });
      socket.once('connect', () => {
        socket.destroy();
        resolve();
      });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() - start >= timeoutMs) {
          reject(new Error(`Timed out waiting for Remotion Studio on ${host}:${port}`));
          return;
        }
        setTimeout(tryConnect, 100);
      });
    };
    tryConnect();
  });
}

async function main() {
  const upstreamPort = process.env.REMOTION_STUDIO_PORT
    ? Number(process.env.REMOTION_STUDIO_PORT)
    : await findFreePort(UPSTREAM_HOST);

  const extraArgs = process.argv.slice(2);
  const child = spawn(
    process.execPath,
    [
      remotionCliPath,
      'studio',
      '--port',
      String(upstreamPort),
      '--no-open',
      ...extraArgs,
    ],
    {
      cwd: projectRoot,
      env: process.env,
      stdio: 'inherit',
    },
  );

  let server = null;
  let shuttingDown = false;

  const shutdown = (exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (server) {
      server.close();
      server.closeAllConnections?.();
    }
    if (!child.killed && child.exitCode === null) {
      child.kill('SIGTERM');
    }
    process.exit(exitCode);
  };

  process.on('SIGINT', () => shutdown(0));
  process.on('SIGTERM', () => shutdown(0));

  child.on('exit', (code, signal) => {
    if (!shuttingDown) {
      shutdown(code ?? (signal ? 1 : 0));
    }
  });

  await waitForPort(UPSTREAM_HOST, upstreamPort);

  server = http.createServer((req, res) => {
    const headers = buildUpstreamHeaders(req.headers, trustedHosts);

    const proxyReq = http.request(
      {
        hostname: UPSTREAM_HOST,
        port: upstreamPort,
        path: req.url,
        method: req.method,
        headers,
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
        proxyRes.pipe(res);
      },
    );

    // Keep SSE streams (e.g. /api/live-events) open indefinitely
    req.setTimeout(0);
    proxyReq.setTimeout(0);

    proxyReq.on('error', (err) => {
      if (!res.headersSent) {
        res.writeHead(502, { 'content-type': 'application/json' });
      }
      if (!res.writableEnded) {
        res.end(JSON.stringify({ error: `Studio proxy error: ${err.message}` }));
      }
    });

    res.on('close', () => {
      if (!res.writableEnded && !proxyReq.destroyed) {
        proxyReq.destroy();
      }
    });

    req.pipe(proxyReq);
  });

  server.on('upgrade', (req, clientSocket, head) => {
    const headers = buildUpstreamHeaders(req.headers, trustedHosts);
    const upstreamSocket = net.connect(upstreamPort, UPSTREAM_HOST, () => {
      const headerLines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
      for (const [key, value] of Object.entries(headers)) {
        if (value === undefined) continue;
        if (Array.isArray(value)) {
          for (const v of value) headerLines.push(`${key}: ${v}`);
        } else {
          headerLines.push(`${key}: ${value}`);
        }
      }
      upstreamSocket.write(`${headerLines.join('\r\n')}\r\n\r\n`);
      if (head && head.length > 0) {
        upstreamSocket.write(head);
      }
      upstreamSocket.pipe(clientSocket);
      clientSocket.pipe(upstreamSocket);
    });

    upstreamSocket.on('error', () => clientSocket.destroy());
    clientSocket.on('error', () => upstreamSocket.destroy());
  });

  server.listen(LISTEN_PORT, LISTEN_HOST, () => {
    console.log(
      `Remotion Studio proxy listening on http://${LISTEN_HOST}:${LISTEN_PORT} -> http://${UPSTREAM_HOST}:${upstreamPort}`,
    );
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
