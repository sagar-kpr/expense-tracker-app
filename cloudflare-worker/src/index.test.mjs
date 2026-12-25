import assert from "node:assert/strict";
import { createSign, generateKeyPairSync } from "node:crypto";
import { beforeEach, test } from "node:test";
import worker from "./index.js";

const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...keys.publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256" };
const env = {
  FIREBASE_PROJECT_ID: "demo",
  FIREBASE_CLIENT_EMAIL: "worker@demo",
  FIREBASE_PRIVATE_KEY: keys.privateKey.export({ type: "pkcs8", format: "pem" }),
};
let commits;
let userFields;
console.error = () => {};
globalThis.fetch = async (url, options) => {
  if (url.includes("/jwk/")) return Response.json({ keys: [jwk] });
  if (url.includes("oauth2")) return Response.json({ access_token: "x", expires_in: 3600 });
  if (url.endsWith(":commit")) { commits.push(JSON.parse(options.body)); return Response.json({}); }
  return userFields ? Response.json({ fields: userFields }) : new Response("", { status: 404 });
};
beforeEach(() => { commits = []; userFields = {}; });

const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const idToken = () => {
  const claims = { aud: "demo", iss: "https://securetoken.google.com/demo", sub: "u1", exp: Date.now() / 1000 + 600 };
  const unsigned = `${encode({ alg: "RS256", kid: "k1" })}.${encode(claims)}`;
  return `${unsigned}.${createSign("RSA-SHA256").update(unsigned).sign(keys.privateKey, "base64url")}`;
};
const post = async (path, message, headers = {}) => {
  const response = await worker.fetch(new Request(`https://w${path}`, { method: "POST", headers, body: JSON.stringify({ message }) }), env);
  return { status: response.status, body: await response.json() };
};

test("signed-in requests are stored for the token owner", async () => {
  const result = await post("/api/pending-transactions", "Rs 500 debited at shop A", { Authorization: `Bearer ${idToken()}` });
  assert.equal(result.status, 200);
  assert.equal(result.body.stored, true);
  assert.equal(result.body.pending.userId, "u1");
  assert.equal(commits.length, 1);
  assert.equal((await post("/api/pending-transactions", "Rs 1 debited", { Authorization: "Bearer a.b.c" })).status, 401);
});

test("a secure link requires its token, while older links keep working", async () => {
  assert.equal((await post("/api/u2/pending-transactions", "Rs 10 debited legacy")).status, 200);
  userFields = { automationToken: { stringValue: "secret" } };
  assert.equal((await post("/api/u2/pending-transactions", "Rs 11 debited")).status, 401);
  assert.equal((await post("/api/u2/pending-transactions?token=wrong", "Rs 11 debited")).status, 401);
  assert.equal((await post("/api/u2/pending-transactions?token=secret", "Rs 11 debited")).status, 200);
  assert.equal(commits.length, 2);
  userFields = null;
  assert.equal((await post("/api/nobody/pending-transactions", "Rs 11 debited")).status, 404);
});

test("equal amounts are kept, and only a repeated message is a duplicate", async () => {
  assert.equal((await post("/api/u3/pending-transactions", "Rs 20 debited Ref 1")).body.stored, true);
  assert.equal((await post("/api/u3/pending-transactions", "Rs 20 debited Ref 2")).body.stored, true);
  assert.equal((await post("/api/u3/pending-transactions", "Rs 20 debited Ref 2")).body.reason, "duplicate-message");
});
