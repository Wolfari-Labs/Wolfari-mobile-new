import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import test from "node:test";
import { sha256 } from "@noble/hashes/sha2.js";
import { googleErrorMessage } from "../src/features/auth/google/google-errors.ts";
import { APP_RETURN, createGoogleRequest, expectGoogleReturn, googleConfig, GoogleSignInError, isGoogleReturn, readGoogleReturn, reportGoogleReturn } from "../src/features/auth/google/google-oauth.ts";
import { createAuthSession } from "../src/features/auth/session/auth-session.ts";
import { ApiError } from "../src/shared/api/api-client.ts";

const redirect = "https://wolfari.example.test/auth/google/callback";
const crypto = {
  random: () => new Uint8Array(randomBytes(32)),
  sha256: (text) => sha256(new TextEncoder().encode(text)),
};
const start = (now) => createGoogleRequest(googleConfig(" web-client ", redirect), crypto, now);
const reason = (value) => (error) => error instanceof GoogleSignInError && error.reason === value;

test("Google needs a client ID and an https callback", () => {
  assert.equal(googleConfig("", redirect), null);
  assert.equal(googleConfig("web-client", undefined), null);
  assert.equal(googleConfig("web-client", "http://127.0.0.1:5173/auth/google/callback"), null);
  assert.deepEqual(googleConfig(" web-client ", redirect), { clientId: "web-client", redirectUri: redirect });
});

test("the request uses S256 and a state the web callback recognises", async () => {
  const request = start();
  const url = new URL(request.url);
  assert.equal(url.origin + url.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.match(request.state, /^app\.[A-Za-z0-9_-]{43}$/);
  assert.match(request.verifier, /^[A-Za-z0-9_-]{43}$/);
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    client_id: "web-client", redirect_uri: redirect, response_type: "code", scope: "openid email profile",
    state: request.state, code_challenge: createHash("sha256").update(request.verifier).digest("base64url"),
    code_challenge_method: "S256", prompt: "select_account",
  });
  assert.ok(!request.url.includes(request.verifier));
  assert.notEqual(start().state, request.state);
});

test("only the answer to this request becomes API input", async () => {
  const request = start(0);
  const link = `${APP_RETURN}?code=4%2Fone-use&state=${request.state}`;
  assert.deepEqual(readGoogleReturn(link, request, 1), { code: "4/one-use", code_verifier: request.verifier, redirect_uri: redirect });
  const other = start(0);
  assert.throws(() => readGoogleReturn(link, other, 1), reason("invalid"));
  assert.throws(() => readGoogleReturn(`${link}&state=${request.state}`, request, 1), reason("invalid"));
  assert.throws(() => readGoogleReturn(`${link}&code=two`, request, 1), reason("invalid"));
  assert.throws(() => readGoogleReturn(`${APP_RETURN}?state=${request.state}`, request, 1), reason("invalid"));
  assert.throws(() => readGoogleReturn(`${APP_RETURN}?error=access_denied&state=${request.state}`, request, 1), reason("cancelled"));
  assert.throws(() => readGoogleReturn(link, request, 10 * 60_000), reason("expired"));
});

test("the return link is told apart from other links", () => {
  for (const path of [`${APP_RETURN}?code=a`, "/auth/google?code=a", "auth/google/?error=x"]) assert.ok(isGoogleReturn(path), path);
  for (const path of ["wolfarimobile://invitation?code=a", "/auth/googled?code=a", "https://evil.test/auth/google?code=a", "/x/auth/google"]) assert.ok(!isGoogleReturn(path), path);
});

test("a link that arrives after the app is back in front is still found", async () => {
  const returned = expectGoogleReturn();
  const waited = returned.wait(1000);
  reportGoogleReturn("late");
  assert.equal(await waited, "late");
  returned.stop();
  const next = expectGoogleReturn();
  assert.equal(await next.wait(5), undefined);
  next.stop();
  reportGoogleReturn("nobody is waiting");
});

test("Google failures are explained without blaming a password", () => {
  assert.match(googleErrorMessage(new ApiError("STATE_CONFLICT", "x", 409, false, undefined, "GOOGLE_LINK_REQUIRED")), /đã có tài khoản/);
  assert.match(googleErrorMessage(new ApiError("UNAUTHENTICATED", "x", 401)), /chưa thể đăng nhập bằng Google/);
  assert.match(googleErrorMessage(new ApiError("SERVICE_UNAVAILABLE", "x", 503)), /kết nối với Google/);
  assert.match(googleErrorMessage(new GoogleSignInError("cancelled")), /chưa hoàn tất/);
});

test("a Google sign-in starts and saves the same session as a password", async () => {
  let saved = null;
  const session = createAuthSession({
    storage: { get: async () => saved, set: async (value) => { saved = value; }, clear: async () => { saved = null; } },
    login: async () => assert.fail("no password login"), refresh: async () => assert.fail("no refresh"),
  });
  const tokens = { access_token: "access", refresh_token: "refresh", token_type: "Bearer", expires_in: 900, profile: { id: "user" } };
  await session.signInWith(async () => tokens);
  assert.equal(session.getSnapshot().status, "authenticated");
  assert.equal(saved, "refresh");
  await assert.rejects(session.signInWith(async () => { throw new ApiError("UNAUTHENTICATED", "x", 401); }));
});
