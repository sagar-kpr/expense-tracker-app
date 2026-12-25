import { parseSmsMessageResult } from "../../utils/smsParser.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Origin": "*",
};

const FIRESTORE_SCOPE = "https://www.googleapis.com/auth/datastore";
const FIRESTORE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const FIRESTORE_API_BASE = (projectId) =>
  `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;

let cachedFirestoreAccessToken;
let cachedFirestoreAccessTokenExpiry = 0;
let cachedJwks;
const recentMessages = new Map();
const DUPLICATE_MESSAGE_WINDOW_MS = 7_000;

const jsonResponse = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
    },
    status,
  });

const errorResponse = (message, status = 500, details = {}) =>
  jsonResponse(
    {
      details,
      error: message,
    },
    status,
  );

const normalizeMessageKey = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const getPendingDuplicateKey = (rawMessage) => normalizeMessageKey(rawMessage);

/** Only an identical message is a duplicate; equal amounts can be real payments. */
const claimMessage = (userId, message, now = Date.now()) => {
  for (const [key, timestamp] of recentMessages) {
    if (now - timestamp > DUPLICATE_MESSAGE_WINDOW_MS) recentMessages.delete(key);
  }

  const key = `${userId}:${getPendingDuplicateKey(message)}`;

  if (recentMessages.has(key)) {
    return null;
  }

  recentMessages.set(key, now);

  return () => recentMessages.delete(key);
};

const toBase64Url = (input) => {
  const bytes =
    typeof input === "string"
      ? new TextEncoder().encode(input)
      : input instanceof ArrayBuffer
        ? new Uint8Array(input)
        : input instanceof Uint8Array
          ? input
          : new Uint8Array(input);

  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
};

const pemToArrayBuffer = (pem) => {
  const normalized = String(pem || "")
    .trim()
    .replace(/^"(.*)"$/s, "$1")
    .replace(/\\n/g, "\n");

  const clean = normalized
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes.buffer;
};

const toFirestoreValue = (value) => {
  if (value === null || value === undefined) {
    return { nullValue: null };
  }

  if (Array.isArray(value)) {
    return {
      arrayValue: {
        values: value.map(toFirestoreValue),
      },
    };
  }

  if (value instanceof Date) {
    return { timestampValue: value.toISOString() };
  }

  switch (typeof value) {
    case "string":
      return { stringValue: value };
    case "number":
      return Number.isInteger(value)
        ? { integerValue: String(value) }
        : { doubleValue: value };
    case "boolean":
      return { booleanValue: value };
    case "object":
      return {
        mapValue: {
          fields: toFirestoreFields(value),
        },
      };
    default:
      return { stringValue: String(value) };
  }
};

const toFirestoreFields = (value) =>
  Object.fromEntries(
    Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .map(([key, item]) => [key, toFirestoreValue(item)]),
  );

const getServiceAccountAccessToken = async (env) => {
  const now = Date.now();

  if (
    cachedFirestoreAccessToken &&
    cachedFirestoreAccessTokenExpiry > now + 30_000
  ) {
    return cachedFirestoreAccessToken;
  }

  if (!env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY) {
    throw new Error("Missing Firestore service account credentials.");
  }

  const issuedAt = Math.floor(now / 1000);
  const assertionPayload = {
    aud: FIRESTORE_TOKEN_URL,
    exp: issuedAt + 3600,
    iat: issuedAt,
    iss: env.FIREBASE_CLIENT_EMAIL,
    scope: FIRESTORE_SCOPE,
  };
  const header = {
    alg: "RS256",
    typ: "JWT",
  };
  const unsignedToken = `${toBase64Url(
    JSON.stringify(header),
  )}.${toBase64Url(JSON.stringify(assertionPayload))}`;
  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(env.FIREBASE_PRIVATE_KEY),
    {
      hash: "SHA-256",
      name: "RSASSA-PKCS1-v1_5",
    },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    new TextEncoder().encode(unsignedToken),
  );
  const assertion = `${unsignedToken}.${toBase64Url(signature)}`;

  const tokenResponse = await fetch(FIRESTORE_TOKEN_URL, {
    body: new URLSearchParams({
      assertion,
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    }),
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    method: "POST",
  });

  if (!tokenResponse.ok) {
    const text = await tokenResponse.text();
    throw new Error(
      `Unable to mint Firestore access token (${tokenResponse.status}): ${text.slice(0, 500)}`,
    );
  }

  const tokenData = await tokenResponse.json();

  cachedFirestoreAccessToken = tokenData.access_token;
  cachedFirestoreAccessTokenExpiry =
    now + Number(tokenData.expires_in || 3600) * 1000;

  return cachedFirestoreAccessToken;
};

const getFirestoreDocument = async (env, documentPath) => {
  const accessToken = await getServiceAccountAccessToken(env);
  const response = await fetch(
    `${FIRESTORE_API_BASE(env.FIREBASE_PROJECT_ID)}/${documentPath}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      method: "GET",
    },
  );

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `Firestore read failed (${response.status}): ${text.slice(0, 500)}`,
    );
  }

  return response.json();
};

const getUserDocument = (env, userId) =>
  getFirestoreDocument(env, `users/${encodeURIComponent(userId)}`);

const secretsMatch = async (left, right) => {
  const digest = async (value) =>
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    );
  const [a, b] = await Promise.all([digest(left), digest(right)]);

  return a.reduce((diff, byte, index) => diff | (byte ^ b[index]), 0) === 0;
};

const buildPendingTransactionRecord = (
  message,
  senderId,
  classification,
  source,
) => ({
  amount: classification.amount,
  category: classification.category,
  createdAt: new Date().toISOString(),
  description: classification.summary,
  duplicateKey: getPendingDuplicateKey(message),
  rawMessage: String(message || ""),
  senderId: senderId || undefined,
  source: source || "web-api",
  status: "pending",
  transactionDate: classification.transactionDate || new Date().toISOString(),
  type: classification.type,
  updatedAt: Date.now(),
});

const writePendingTransactionToFirestore = async (env, userId, transaction) => {
  const accessToken = await getServiceAccountAccessToken(env);
  const documentName = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${userId}/pendingTransactions/${transaction.id}`;
  const response = await fetch(
    `${FIRESTORE_API_BASE(env.FIREBASE_PROJECT_ID)}:commit`,
    {
      body: JSON.stringify({
        writes: [
          {
            update: {
              fields: toFirestoreFields({
                ...transaction,
                userId,
              }),
              name: documentName,
            },
          },
        ],
      }),
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      method: "POST",
    },
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `Firestore write failed (${response.status}): ${text.slice(0, 500)}`,
    );
  }

  return response.json();
};

const classifySmsTransaction = async (message) => {
  // The phone automation has already chosen which messages to forward.
  const { transaction } = await parseSmsMessageResult(message, "manual-paste");

  if (!transaction) {
    return {
      amount: 0,
      category: "",
      isTransaction: false,
      summary: "",
      transactionDate: null,
      type: "none",
    };
  }

  return {
    amount: transaction.amount,
    category: transaction.category,
    isTransaction: true,
    summary: message.replace(/\s+/g, " ").trim(),
    transactionDate: transaction.transactionDate,
    type: transaction.type,
  };
};

const parsePendingTransactionsPath = (pathname) => {
  const parts = pathname.split("/").filter(Boolean);

  if (
    parts.length !== 3 ||
    parts[0] !== "api" ||
    parts[2] !== "pending-transactions"
  ) {
    return null;
  }

  return parts[1] || null;
};

const base64UrlToBytes = (value) => {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(
    normalized.length + ((4 - (normalized.length % 4)) % 4),
    "=",
  );
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
};

const base64UrlToJson = (value) =>
  JSON.parse(new TextDecoder().decode(base64UrlToBytes(value)));

const getFirebaseJwks = async (refresh = false) => {
  if (cachedJwks && !refresh) {
    return cachedJwks;
  }

  const response = await fetch(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  );

  if (!response.ok) {
    throw new Error("Could not load Firebase signing keys.");
  }

  cachedJwks = await response.json();

  return cachedJwks;
};

const verifyFirebaseIdToken = async (idToken, projectId) => {
  const parts = idToken.split(".");

  if (parts.length !== 3) {
    throw new Error("Invalid token format.");
  }

  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  const header = base64UrlToJson(encodedHeader);
  const payload = base64UrlToJson(encodedPayload);

  if (header.alg !== "RS256" || typeof header.kid !== "string") {
    throw new Error("Unsupported token header.");
  }

  const findKey = (jwks) => jwks.keys?.find((key) => key.kid === header.kid);
  // Google rotates these keys, so refresh once when the key is unknown.
  const jwk =
    findKey(await getFirebaseJwks()) || findKey(await getFirebaseJwks(true));

  if (!jwk) {
    throw new Error("Unknown Firebase signing key.");
  }

  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { hash: "SHA-256", name: "RSASSA-PKCS1-v1_5" },
    false,
    ["verify"],
  );
  const isValidSignature = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    base64UrlToBytes(encodedSignature),
    new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`),
  );

  if (!isValidSignature) {
    throw new Error("Invalid token signature.");
  }

  const nowSeconds = Math.floor(Date.now() / 1000);

  if (
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    typeof payload.sub !== "string" ||
    !payload.sub ||
    Number(payload.exp) <= nowSeconds
  ) {
    throw new Error("Invalid token claims.");
  }

  return payload;
};

const getBearerToken = (request) => {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);

  return match?.[1] || null;
};

const storePendingTransaction = async (request, env, userId) => {
  let data;

  try {
    data = await request.json();
  } catch {
    return errorResponse("Invalid JSON body.", 400);
  }

  const readText = (value) => (typeof value === "string" ? value.trim() : "");
  const message = readText(data?.message);

  if (!message) {
    return errorResponse("SMS message is required.", 400);
  }

  if (message.length > 2000) {
    return errorResponse("SMS message is too long.", 400);
  }

  const result = await classifySmsTransaction(message);

  if (!result.isTransaction) {
    return jsonResponse({ pending: null, reason: "not-a-transaction", result });
  }

  const releaseMessage = claimMessage(userId, message);

  if (!releaseMessage) {
    return jsonResponse({
      pending: null,
      reason: "duplicate-message",
      result,
      stored: false,
    });
  }

  const pending = {
    ...buildPendingTransactionRecord(
      message,
      readText(data?.senderId),
      result,
      readText(data?.source),
    ),
    id: `sms_${crypto.randomUUID()}`,
    userId,
  };

  try {
    await writePendingTransactionToFirestore(env, userId, pending);
  } catch (error) {
    // Let the automation retry this message immediately.
    releaseMessage();
    throw error;
  }

  return jsonResponse({ pending, result, stored: true });
};

const handlePendingTransactionStore = async (request, env) => {
  const token = getBearerToken(request);

  if (!token) {
    return errorResponse("Missing authorization token.", 401);
  }

  let payload;

  try {
    payload = await verifyFirebaseIdToken(token, env.FIREBASE_PROJECT_ID);
  } catch (error) {
    console.error("Firebase token verification failed", error);

    return errorResponse("Unauthorized.", 401);
  }

  try {
    return await storePendingTransaction(
      request,
      env,
      payload.user_id || payload.sub,
    );
  } catch (error) {
    console.error("Pending transaction store failed", error);

    return errorResponse("Unable to store pending transaction.", 500);
  }
};

const handleUidPendingTransactionStore = async (request, env, userId) => {
  try {
    const user = await getUserDocument(env, userId);

    if (!user) {
      return errorResponse("User not found.", 404);
    }

    // Links created before tokens existed keep working until the user creates a
    // secure link in the app. From then on the token is required.
    const expected = user.fields?.automationToken?.stringValue;
    const provided = new URL(request.url).searchParams.get("token") || "";

    if (expected && !(await secretsMatch(provided, expected))) {
      return errorResponse("Invalid automation link.", 401);
    }

    return await storePendingTransaction(request, env, userId);
  } catch (error) {
    console.error("UID pending transaction handler failed", error);

    return errorResponse("Unable to store pending transaction.", 500);
  }
};

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: CORS_HEADERS, status: 204 });
    }

    const pathname = new URL(request.url).pathname.replace(/\/+$/, "") || "/";

    if (request.method !== "POST") {
      return errorResponse("Method not allowed.", 405);
    }

    const pendingUserId = parsePendingTransactionsPath(pathname);
    if (pendingUserId) {
      return handleUidPendingTransactionStore(request, env, pendingUserId);
    }

    if (pathname === "/api/pending-transactions") {
      return handlePendingTransactionStore(request, env);
    }

    const token = getBearerToken(request);

    if (!token) {
      return errorResponse("Missing authorization token.", 401);
    }

    try {
      await verifyFirebaseIdToken(token, env.FIREBASE_PROJECT_ID);
    } catch (error) {
      console.error("Firebase token verification failed", error);

      return errorResponse("Unauthorized.", 401, {
        phase: "firebase-auth",
      });
    }

    let data;

    try {
      data = await request.json();
    } catch {
      return errorResponse("Invalid JSON body.", 400);
    }

    const message = data?.message;

    if (typeof message !== "string" || !message.trim()) {
      return jsonResponse({ error: "SMS message is required." }, 400);
    }

    if (message.length > 2000) {
      return errorResponse("SMS message is too long.", 400);
    }

    return jsonResponse(
      await classifySmsTransaction(message.trim()),
    );
  },
};
