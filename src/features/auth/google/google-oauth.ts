/**
 * Google sign-in for the app. Google returns only to the https page registered for Wolfari's web
 * client, so the web callback passes the answer on to APP_RETURN. The one-use code is worthless
 * without the PKCE verifier, which never leaves this device except to Wolfari's own API.
 */
export const APP_RETURN = "wolfarimobile://auth/google";
const LIFETIME_MS = 10 * 60_000;

export type GoogleConfig = { clientId: string; redirectUri: string };
export type GoogleInput = { code: string; code_verifier: string; redirect_uri: string };
export type GoogleRequest = { url: string; state: string; verifier: string; redirectUri: string; expiresAt: number };

export class GoogleSignInError extends Error {
  readonly reason: "cancelled" | "invalid" | "expired" | "unavailable";

  constructor(reason: GoogleSignInError["reason"]) {
    super(reason);
    this.name = "GoogleSignInError";
    this.reason = reason;
  }
}

/** Both public values, or null when this build has no Google sign-in. */
export function googleConfig(clientId?: string, redirectUri?: string): GoogleConfig | null {
  const id = clientId?.trim();
  const uri = redirectUri?.trim();
  return id && uri && /^https:\/\/[^\s?#]+$/.test(uri) ? { clientId: id, redirectUri: uri } : null;
}

export function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function createGoogleRequest(
  config: GoogleConfig,
  crypto: { random: () => Uint8Array; sha256: (text: string) => Uint8Array },
  now = Date.now(),
): GoogleRequest {
  // The web callback recognises the app by this prefix.
  const state = `app.${base64url(crypto.random())}`;
  const verifier = base64url(crypto.random());
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: base64url(crypto.sha256(verifier)),
    code_challenge_method: "S256",
    // The phone's browser may stay signed in to Google; always let people pick the account.
    prompt: "select_account",
  });
  return {
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    state,
    verifier,
    redirectUri: config.redirectUri,
    expiresAt: now + LIFETIME_MS,
  };
}

/** The API input from the link that came back, only when it answers `request`. */
export function readGoogleReturn(link: string, request: GoogleRequest, now = Date.now()): GoogleInput {
  const params = new URLSearchParams(link.split("#")[0]!.split("?")[1] ?? "");
  if (!isGoogleReturn(link) || params.getAll("state").length !== 1 || params.get("state") !== request.state) throw new GoogleSignInError("invalid");
  if (request.expiresAt <= now) throw new GoogleSignInError("expired");
  if (params.has("error")) throw new GoogleSignInError(params.get("error") === "access_denied" ? "cancelled" : "invalid");
  const code = params.get("code");
  if (!code || code.length > 2048 || params.getAll("code").length !== 1) throw new GoogleSignInError("invalid");
  return { code, code_verifier: request.verifier, redirect_uri: request.redirectUri };
}

/** wolfarimobile://auth/google?…, with or without its scheme (the router may drop it). */
export function isGoogleReturn(path: string): boolean {
  return /^(?:wolfarimobile:\/\/)?\/?auth\/google\/?(?:[?#]|$)/.test(path);
}

// Android reports "app is in front again" and "a link arrived" separately, in either order.
// The link is kept here so a sign-in that saw the first one can still find the second.
let waiting: ((link: string) => void) | null = null;
export function reportGoogleReturn(link: string) {
  waiting?.(link);
}
/** Listens for one link; `wait` gives it up to `ms` more to arrive. */
export function expectGoogleReturn() {
  let link: string | undefined;
  let arrived: (() => void) | undefined;
  const listener = (value: string) => {
    link ??= value;
    arrived?.();
  };
  waiting = listener;
  return {
    async wait(ms: number) {
      if (!link) {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, ms);
          arrived = () => {
            clearTimeout(timer);
            resolve();
          };
        });
      }
      return link;
    },
    stop() {
      if (waiting === listener) waiting = null;
    },
  };
}
