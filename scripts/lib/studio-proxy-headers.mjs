/**
 * Normalizes Host headers for Remotion Studio running behind a reverse proxy
 * (such as AI Studio's Cloud Run preview proxy) while preserving Remotion's
 * same-origin CSRF protection for untrusted origins.
 */

export function collectTrustedHosts(env = process.env) {
  const hosts = new Set();

  const addHost = (raw) => {
    if (!raw || typeof raw !== 'string') return;
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed) return;
    hosts.add(trimmed);
    if (trimmed.startsWith('ais-dev-')) {
      hosts.add(`ais-pre-${trimmed.slice('ais-dev-'.length)}`);
    } else if (trimmed.startsWith('ais-pre-')) {
      hosts.add(`ais-dev-${trimmed.slice('ais-pre-'.length)}`);
    }
  };

  if (env.APP_URL) {
    try {
      addHost(new URL(env.APP_URL).host);
    } catch {
      // Ignore malformed APP_URL
    }
  }

  if (env.NG_ALLOWED_HOSTS) {
    for (const part of env.NG_ALLOWED_HOSTS.split(',')) {
      addHost(part);
    }
  }

  return hosts;
}

function stripDefaultPort(host, proto) {
  if (!host) return host;
  const lowerProto = typeof proto === 'string' ? proto.split(',')[0].trim().toLowerCase() : '';
  if (lowerProto === 'https' && host.endsWith(':443')) {
    return host.slice(0, -4);
  }
  if (lowerProto === 'http' && host.endsWith(':80')) {
    return host.slice(0, -3);
  }
  return host;
}

export function buildUpstreamHeaders(incomingHeaders, trustedHosts = new Set()) {
  const headers = { ...incomingHeaders };

  const rawOrigin = incomingHeaders.origin;
  if (typeof rawOrigin === 'string') {
    try {
      const originHost = new URL(rawOrigin).host;
      if (originHost && trustedHosts.has(originHost.toLowerCase())) {
        headers.host = originHost;
        return headers;
      }
    } catch {
      // Invalid Origin header: leave Host untouched so Remotion rejects it
      return headers;
    }
  }

  const rawForwardedHost = incomingHeaders['x-forwarded-host'];
  if (typeof rawForwardedHost === 'string') {
    const first = rawForwardedHost.split(',')[0].trim();
    const normalized = stripDefaultPort(first, incomingHeaders['x-forwarded-proto']);
    if (normalized) {
      headers.host = normalized;
    }
  }

  return headers;
}
