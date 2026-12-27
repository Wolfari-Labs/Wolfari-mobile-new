import { sha256 } from "@noble/hashes/sha2.js";
import Constants from "expo-constants";
import { Platform } from "react-native";

import { randomUUID } from "@/shared/operations/operation-id";
import { APP_RETURN, createGoogleRequest, expectGoogleReturn, googleConfig, GoogleSignInError, readGoogleReturn, type GoogleInput } from "./google-oauth";

const config = googleConfig(process.env.EXPO_PUBLIC_GOOGLE_OAUTH_CLIENT_ID, process.env.EXPO_PUBLIC_GOOGLE_OAUTH_REDIRECT_URI);
/** Time for the return link after Android reports the app in front. */
const LATE_LINK_MS = 800;

/** False hides the button: this build was made without Google's public client ID. */
export const googleSignInEnabled = config !== null;

/** Opens Google in the system browser and resolves with what the API needs. */
export async function requestGoogleCode(): Promise<GoogleInput> {
  // Expo Go and the web preview cannot receive wolfarimobile:// links. Development builds can, but
  // SDK 58 reports them as StoreClient too; only Expo Go fills in expoGoConfig.
  if (!config || Platform.OS === "web" || Constants.expoGoConfig != null) throw new GoogleSignInError("unavailable");
  // Loaded on use, so a build from before this native module still opens its sign-in screen.
  const browser = await import("expo-web-browser").catch(() => null);
  if (!browser) throw new GoogleSignInError("unavailable");
  const digest = (text: string) => sha256(new TextEncoder().encode(text));
  // Two v4 UUIDs carry 244 secure random bits; no ExpoCrypto module is needed.
  const request = createGoogleRequest(config, { random: () => digest(randomUUID() + randomUUID()), sha256: digest });
  const returned = expectGoogleReturn();
  try {
    const result = await browser.openAuthSessionAsync(request.url, APP_RETURN);
    const link = result.type === "success" ? result.url : Platform.OS === "android" ? await returned.wait(LATE_LINK_MS) : undefined;
    if (!link) throw new GoogleSignInError("cancelled");
    return readGoogleReturn(link, request);
  } finally {
    returned.stop();
  }
}
