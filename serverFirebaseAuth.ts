import crypto from 'crypto';

interface ServiceAccountCredentials {
  projectId: string;
  clientEmail: string;
  privateKey: string;
  tokenUri: string;
}

export interface FirebaseServiceAccountStatus {
  configured: boolean;
  loaded: boolean;
  projectId?: string;
  clientEmail?: string;
  reason?: string;
}

interface CachedAccessToken {
  accessToken: string;
  expiresAtMs: number;
}

const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';
const DATASTORE_SCOPE = 'https://www.googleapis.com/auth/datastore';
const TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000;

let parsedOnce = false;
let cachedCredentials: ServiceAccountCredentials | null = null;
let cachedStatus: FirebaseServiceAccountStatus = {
  configured: false,
  loaded: false,
  reason: 'FIREBASE_SERVICE_ACCOUNT_JSON is not set.',
};
let cachedToken: CachedAccessToken | null = null;
let inFlightTokenPromise: Promise<string | null> | null = null;

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=+$/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function unwrapOuterQuotes(raw: string): string {
  let trimmed = raw.trim();
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function parseServiceAccountCredentials(): {
  credentials: ServiceAccountCredentials | null;
  status: FirebaseServiceAccountStatus;
} {
  if (parsedOnce) {
    return { credentials: cachedCredentials, status: cachedStatus };
  }
  parsedOnce = true;

  const rawEnv = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!rawEnv || !rawEnv.trim()) {
    cachedCredentials = null;
    cachedStatus = {
      configured: false,
      loaded: false,
      reason: 'FIREBASE_SERVICE_ACCOUNT_JSON is not set.',
    };
    return { credentials: null, status: cachedStatus };
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(unwrapOuterQuotes(rawEnv)) as Record<string, unknown>;
  } catch {
    cachedCredentials = null;
    cachedStatus = {
      configured: true,
      loaded: false,
      reason: 'Invalid JSON format in FIREBASE_SERVICE_ACCOUNT_JSON.',
    };
    return { credentials: null, status: cachedStatus };
  }

  const projectId = typeof parsed.project_id === 'string' ? parsed.project_id.trim() : '';
  const clientEmail = typeof parsed.client_email === 'string' ? parsed.client_email.trim() : '';
  const rawPrivateKey = typeof parsed.private_key === 'string' ? parsed.private_key : '';
  const privateKey = rawPrivateKey.replace(/\\n/g, '\n').trim();
  const tokenUriRaw = typeof parsed.token_uri === 'string' ? parsed.token_uri.trim() : '';
  const tokenUri =
    tokenUriRaw && /^https:\/\//i.test(tokenUriRaw) ? tokenUriRaw : DEFAULT_TOKEN_URI;

  if (!projectId || !clientEmail || !clientEmail.includes('@')) {
    cachedCredentials = null;
    cachedStatus = {
      configured: true,
      loaded: false,
      reason: 'Missing valid project_id or client_email.',
    };
    return { credentials: null, status: cachedStatus };
  }

  if (
    !privateKey ||
    !privateKey.includes('BEGIN PRIVATE KEY') ||
    !privateKey.includes('END PRIVATE KEY')
  ) {
    cachedCredentials = null;
    cachedStatus = {
      configured: true,
      loaded: false,
      reason: 'Missing valid PEM private_key.',
    };
    return { credentials: null, status: cachedStatus };
  }

  cachedCredentials = { projectId, clientEmail, privateKey, tokenUri };
  cachedStatus = {
    configured: true,
    loaded: true,
    projectId,
    clientEmail,
  };
  return { credentials: cachedCredentials, status: cachedStatus };
}

/**
 * Returns non-secret status metadata about Firebase Service Account auth.
 * Never exposes private_key, private_key_id, or access tokens.
 */
export function getFirebaseServiceAccountStatus(): FirebaseServiceAccountStatus {
  return parseServiceAccountCredentials().status;
}

/**
 * Logs a single safe startup line confirming whether Firebase Service Account auth is loaded.
 */
export function logFirebaseServiceAccountStartup(): void {
  const status = getFirebaseServiceAccountStatus();
  if (status.loaded) {
    console.log(
      `[FirebaseAuth] Service Account loaded (project=${status.projectId}, email=${status.clientEmail})`
    );
  } else if (status.configured) {
    console.error(
      `[FirebaseAuth] Service Account configuration error: ${status.reason}`
    );
  } else {
    console.warn(
      '[FirebaseAuth] FIREBASE_SERVICE_ACCOUNT_JSON not set; backend Firestore REST calls will run without Service Account auth.'
    );
  }
}

function createSignedJwtAssertion(creds: ServiceAccountCredentials): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: DATASTORE_SCOPE,
      aud: creds.tokenUri,
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const unsigned = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const signature = base64UrlEncode(signer.sign(creds.privateKey));
  return `${unsigned}.${signature}`;
}

/**
 * Generates and caches a short-lived Google OAuth2 access token from
 * process.env.FIREBASE_SERVICE_ACCOUNT_JSON for backend Firestore REST API calls.
 * Uses Node.js built-in crypto so no external SDK dependency is required.
 */
export async function getFirestoreServiceAccessToken(forceRefresh = false): Promise<string | null> {
  const { credentials } = parseServiceAccountCredentials();
  if (!credentials) return null;

  const nowMs = Date.now();
  if (
    !forceRefresh &&
    cachedToken &&
    cachedToken.expiresAtMs - TOKEN_REFRESH_BUFFER_MS > nowMs
  ) {
    return cachedToken.accessToken;
  }

  if (!forceRefresh && inFlightTokenPromise) {
    return inFlightTokenPromise;
  }

  const fetchToken = async (): Promise<string | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const assertion = createSignedJwtAssertion(credentials);
      const body = new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      });

      const resp = await fetch(credentials.tokenUri, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: body.toString(),
        signal: controller.signal,
      });

      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        console.error(
          `[FirebaseAuth] OAuth2 token exchange failed (${resp.status}):`,
          errText.slice(0, 260)
        );
        return null;
      }

      const data = (await resp.json().catch(() => ({}))) as {
        access_token?: string;
        expires_in?: number;
      };
      const accessToken = typeof data.access_token === 'string' ? data.access_token.trim() : '';
      if (!accessToken) {
        console.error('[FirebaseAuth] OAuth2 token exchange returned empty access_token.');
        return null;
      }

      const expiresInSec =
        typeof data.expires_in === 'number' && data.expires_in > 60 ? data.expires_in : 3600;
      cachedToken = {
        accessToken,
        expiresAtMs: Date.now() + expiresInSec * 1000,
      };
      return accessToken;
    } catch (err) {
      console.error(
        '[FirebaseAuth] OAuth2 token exchange error:',
        err instanceof Error ? err.message : String(err)
      );
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  inFlightTokenPromise = fetchToken().finally(() => {
    inFlightTokenPromise = null;
  });
  return inFlightTokenPromise;
}
