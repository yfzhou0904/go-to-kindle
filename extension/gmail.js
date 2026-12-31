// Gmail sending via OAuth. Uses chrome.identity.launchWebAuthFlow rather than
// getAuthToken so it works in every Chromium browser, not only Google Chrome.
import { GOOGLE_CLIENT_ID } from "./config.js";

const SCOPES = ["https://www.googleapis.com/auth/gmail.send", "email"];
const TOKEN_KEY = "gmailToken"; // {accessToken, expiresAt, email} in storage.local

export function redirectURL() {
  return chrome.identity.getRedirectURL();
}

async function authorize(interactive, loginHint) {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    response_type: "token",
    redirect_uri: redirectURL(),
    scope: SCOPES.join(" "),
    include_granted_scopes: "true",
    ...(interactive ? { prompt: "select_account" } : { prompt: "none" }),
    ...(loginHint ? { login_hint: loginHint } : {}),
  });
  const result = await chrome.identity.launchWebAuthFlow({ url: url.href, interactive });
  const params = new URLSearchParams(new URL(result).hash.slice(1));
  if (params.get("error")) throw new Error(`Google sign-in failed: ${params.get("error")}`);
  const accessToken = params.get("access_token");
  if (!params.get("scope")?.includes("gmail.send")) {
    throw new Error("Gmail send permission was not granted.");
  }
  const email = await fetchEmail(accessToken);
  const token = {
    accessToken,
    email,
    expiresAt: Date.now() + (Number(params.get("expires_in")) - 60) * 1000,
  };
  await chrome.storage.local.set({ [TOKEN_KEY]: token });
  return token;
}

async function fetchEmail(accessToken) {
  const resp = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!resp.ok) throw new Error(`Could not read Google account (${resp.status})`);
  return (await resp.json()).email;
}

export async function signIn() {
  return authorize(true);
}

export async function signOut() {
  const { [TOKEN_KEY]: token } = await chrome.storage.local.get(TOKEN_KEY);
  await chrome.storage.local.remove(TOKEN_KEY);
  if (token?.accessToken) {
    fetch(`https://oauth2.googleapis.com/revoke?token=${token.accessToken}`, { method: "POST" }).catch(() => {});
  }
}

// Returns the signed-in account, or null. Implicit-flow tokens last an hour;
// expired ones are renewed silently without showing UI where possible.
export async function currentAccount() {
  const { [TOKEN_KEY]: token } = await chrome.storage.local.get(TOKEN_KEY);
  if (!token) return null;
  if (Date.now() < token.expiresAt) return token;
  try {
    return await authorize(false, token.email);
  } catch {
    return { ...token, accessToken: null };
  }
}

async function validToken() {
  const account = await currentAccount();
  if (account?.accessToken) return account;
  return authorize(true, account?.email);
}

function encodeMessage(message) {
  const bytes = new TextEncoder().encode(message);
  if (bytes.toBase64) {
    return bytes.toBase64({ alphabet: "base64url", omitPadding: true });
  }

  // Older Chromium builds lack toBase64. Bound spread arguments and keep
  // each non-final chunk aligned to complete three-byte Base64 groups.
  const size = 3 * 8192;
  const chunks = [];
  for (let i = 0; i < bytes.length; i += size) {
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + size))));
  }
  return chunks.join("").replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export async function sendRawMessage(message, from) {
  const account = await validToken();
  if (account.email !== from) throw new Error("Google account changed. Reopen the article before sending.");
  const resp = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${account.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ raw: encodeMessage(message) }),
    },
  );
  if (!resp.ok) {
    let detail = "";
    try {
      detail = (await resp.json()).error?.message ?? "";
    } catch {}
    throw new Error(`Gmail rejected the message (${resp.status}) ${detail}`.trim());
  }
}

export async function accountEmail() {
  return (await currentAccount())?.email ?? null;
}
