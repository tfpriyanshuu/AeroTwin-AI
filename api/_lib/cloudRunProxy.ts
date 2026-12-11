import type { IncomingMessage, ServerResponse } from 'node:http';
import { getVercelOidcToken } from '@vercel/oidc';
import { ExternalAccountClient, Impersonated } from 'google-auth-library';

interface CloudRunProxyConfig {
  projectId: string;
  projectNumber: string;
  serviceAccountEmail: string;
  workloadIdentityPoolId: string;
  workloadIdentityPoolProviderId: string;
  cloudRunUrl: string;
}

function getProxyConfig(): CloudRunProxyConfig {
  const projectId = process.env.GCP_PROJECT_ID?.trim() ?? '';
  const projectNumber = process.env.GCP_PROJECT_NUMBER?.trim() ?? '';
  const serviceAccountEmail = process.env.GCP_SERVICE_ACCOUNT_EMAIL?.trim() ?? '';
  const workloadIdentityPoolId = process.env.GCP_WORKLOAD_IDENTITY_POOL_ID?.trim() ?? '';
  const workloadIdentityPoolProviderId = process.env.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID?.trim() ?? '';
  const rawCloudRunUrl = process.env.CLOUD_RUN_URL?.trim() ?? '';

  const missing: string[] = [];
  if (!projectId) missing.push('GCP_PROJECT_ID');
  if (!projectNumber) missing.push('GCP_PROJECT_NUMBER');
  if (!serviceAccountEmail) missing.push('GCP_SERVICE_ACCOUNT_EMAIL');
  if (!workloadIdentityPoolId) missing.push('GCP_WORKLOAD_IDENTITY_POOL_ID');
  if (!workloadIdentityPoolProviderId) missing.push('GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID');
  if (!rawCloudRunUrl) missing.push('CLOUD_RUN_URL');

  if (missing.length > 0) {
    throw new ProxyConfigError(
      `Missing required server environment variables: ${missing.join(', ')}`
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawCloudRunUrl);
  } catch {
    throw new ProxyConfigError('CLOUD_RUN_URL must be a valid https:// URL.');
  }
  if (parsedUrl.protocol !== 'https:') {
    throw new ProxyConfigError('CLOUD_RUN_URL must use https://.');
  }

  return {
    projectId,
    projectNumber,
    serviceAccountEmail,
    workloadIdentityPoolId,
    workloadIdentityPoolProviderId,
    cloudRunUrl: rawCloudRunUrl.replace(/\/+$/, ''),
  };
}

export class ProxyConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProxyConfigError';
  }
}

async function fetchGoogleIdToken(config: CloudRunProxyConfig): Promise<string> {
  // Verify Vercel OIDC token is available before initiating STS exchange
  await getVercelOidcToken();

  const audience = `//iam.googleapis.com/projects/${config.projectNumber}/locations/global/workloadIdentityPools/${config.workloadIdentityPoolId}/providers/${config.workloadIdentityPoolProviderId}`;

  const externalClient = ExternalAccountClient.fromJSON({
    type: 'external_account',
    audience,
    subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
    token_url: 'https://sts.googleapis.com/v1/token',
    subject_token_supplier: {
      getSubjectToken: async () => getVercelOidcToken(),
    },
  });

  if (!externalClient) {
    throw new Error('Failed to initialize Google ExternalAccountClient.');
  }

  const impersonatedClient = new Impersonated({
    sourceClient: externalClient,
    targetPrincipal: config.serviceAccountEmail,
    lifetime: 3600,
    targetScopes: ['https://www.googleapis.com/auth/cloud-platform'],
  });

  return impersonatedClient.fetchIdToken(config.cloudRunUrl, { includeEmail: true });
}

export function sendJson(
  res: ServerResponse,
  statusCode: number,
  body: unknown,
  extraHeaders?: Record<string, string>
): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      res.setHeader(k, v);
    }
  }
  res.end(JSON.stringify(body));
}

export async function readJsonBody(req: IncomingMessage, maxBytes = 64 * 1024): Promise<string> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new Error('Request body too large.');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    throw new Error('Request body is required.');
  }
  // Validate JSON syntax before forwarding
  JSON.parse(raw);
  return raw;
}

export async function forwardToCloudRun(options: {
  req: IncomingMessage;
  res: ServerResponse;
  allowedMethod: 'GET' | 'POST';
  upstreamPath: string;
  rawBody?: string;
}): Promise<void> {
  const { req, res, allowedMethod, upstreamPath, rawBody } = options;

  if (req.method !== allowedMethod) {
    sendJson(
      res,
      405,
      { detail: `Method ${req.method ?? 'UNKNOWN'} not allowed. Expected ${allowedMethod}.` },
      { Allow: allowedMethod }
    );
    return;
  }

  let config: CloudRunProxyConfig;
  try {
    config = getProxyConfig();
  } catch (err) {
    sendJson(res, 503, {
      detail: err instanceof Error ? err.message : 'Cloud Run proxy is not configured.',
    });
    return;
  }

  let googleIdToken: string;
  try {
    googleIdToken = await fetchGoogleIdToken(config);
  } catch {
    sendJson(res, 502, {
      detail: 'Failed to obtain Google Cloud Run identity token via Workload Identity Federation.',
    });
    return;
  }

  const incomingUrl = new URL(req.url ?? '/', 'http://localhost');
  const targetUrl = new URL(`${config.cloudRunUrl}${upstreamPath}`);
  incomingUrl.searchParams.forEach((value, key) => {
    targetUrl.searchParams.append(key, value);
  });

  const controller = new AbortController();
  const timeoutMs = allowedMethod === 'POST' ? 35_000 : 15_000;
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const upstreamRes = await fetch(targetUrl.toString(), {
      method: allowedMethod,
      headers: {
        Authorization: `Bearer ${googleIdToken}`,
        Accept: 'application/json',
        ...(allowedMethod === 'POST' ? { 'Content-Type': 'application/json' } : {}),
      },
      body: allowedMethod === 'POST' ? rawBody : undefined,
      signal: controller.signal,
    });

    const contentType = upstreamRes.headers.get('content-type') ?? 'application/json; charset=utf-8';
    const responseText = await upstreamRes.text();

    res.statusCode = upstreamRes.status;
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'no-store');
    res.end(responseText);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      sendJson(res, 504, { detail: 'Cloud Run upstream request timed out.' });
      return;
    }
    sendJson(res, 502, { detail: 'Failed to reach Cloud Run backend.' });
  } finally {
    clearTimeout(timeout);
  }
}
