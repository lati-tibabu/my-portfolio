import { NextRequest } from "next/server";
import {
  getAuthClient,
  getServiceClient,
  getMcpResource,
  getOAuthIssuer,
  getPublicOrigin,
  htmlEscape,
  isPortfolioAdmin,
  isSafeRedirectUri,
  parseRequestedScopes,
  randomToken,
  secureHtml,
  hashToken,
} from "../../../../lib/mcp/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type OAuthRequest = {
  client_id: string;
  redirect_uri: string;
  response_type: "code";
  state: string;
  code_challenge: string;
  code_challenge_method: "S256";
  scope: string;
  resource: string;
};

async function validate(params: URLSearchParams, request: Request): Promise<{ value?: OAuthRequest; error?: string; clientName?: string }> {
  const clientId = params.get("client_id") ?? "";
  const redirectUri = params.get("redirect_uri") ?? "";
  const state = params.get("state") ?? "";
  const challenge = params.get("code_challenge") ?? "";
  const challengeMethod = params.get("code_challenge_method") ?? "";
  const resource = params.get("resource") ?? getMcpResource(request);
  const scope = parseRequestedScopes(params.get("scope"));
  if (params.get("response_type") !== "code") return { error: "Only authorization code flow is supported." };
  if (!clientId || !redirectUri || !state || !challenge) return { error: "Required OAuth parameters are missing." };
  if (challengeMethod !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) {
    return { error: "OAuth clients must use PKCE with S256." };
  }
  if (!scope) return { error: "The requested permission scope is not supported." };
  if (resource !== getMcpResource(request)) return { error: "The requested resource does not match this MCP server." };
  const { data: client, error } = await getServiceClient()
    .from("mcp_oauth_clients")
    .select("client_name,redirect_uris")
    .eq("client_id", clientId)
    .maybeSingle();
  if (error || !client) return { error: "Unknown OAuth client." };
  if (!isSafeRedirectUri(redirectUri) || !(client.redirect_uris as string[]).includes(redirectUri)) {
    return { error: "The redirect URI is not registered for this client." };
  }
  return {
    value: {
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
      scope,
      resource,
    },
    clientName: client.client_name as string,
  };
}

function page(title: string, body: string, status = 200, callback?: URL) {
  const refresh = callback ? `<meta http-equiv="refresh" content="0; url=${htmlEscape(callback.href)}">` : "";
  return secureHtml(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${refresh}<title>${htmlEscape(title)}</title><style>
    *{box-sizing:border-box}body{margin:0;background:#f4f6fa;color:#172033;font:16px/1.5 Inter,ui-sans-serif,system-ui,sans-serif;display:grid;min-height:100vh;place-items:center;padding:24px}.card{width:min(100%,480px);background:#fff;border:1px solid #dfe5ef;border-radius:20px;padding:32px;box-shadow:0 18px 60px #16213a18}h1{font-size:25px;line-height:1.2;margin:0 0 10px}p{color:#526078;margin:0 0 22px}.brand{font-size:13px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#4f46e5;margin-bottom:22px}label{display:block;font-weight:600;margin:16px 0 7px}input[type=email],input[type=password]{width:100%;padding:12px 14px;border:1px solid #cbd4e2;border-radius:10px;font:inherit}button{width:100%;margin-top:22px;border:0;border-radius:10px;background:#4f46e5;color:#fff;padding:13px 16px;font:inherit;font-weight:700;cursor:pointer}.access{padding:14px 15px;background:#f4f6ff;border:1px solid #e1e5ff;border-radius:12px;color:#34405b;font-size:14px}.error{padding:12px 14px;background:#fff0f0;border:1px solid #ffcaca;border-radius:10px;color:#a22828;margin-bottom:16px}.fine{font-size:13px;margin:16px 0 0}a{color:#4338ca}
    </style><body><main class="card"><div class="brand">Lati Tibabu · MCP access</div>${body}</main></body></html>`, status);
}

function formMarkup(oauth: OAuthRequest, clientName: string, error?: string) {
  const hidden = Object.entries(oauth).map(([key, value]) => `<input type="hidden" name="${key}" value="${htmlEscape(value)}">`).join("");
  return `<h1>Connect ${htmlEscape(clientName)}</h1><p>Sign in with your portfolio admin account to authorize this connection.</p>${error ? `<div class="error">${htmlEscape(error)}</div>` : ""}<div class="access"><strong>Access requested</strong><br>Read and update portfolio content, including drafts, products, comments, and site settings. Disconnect it anytime in Gemini's Connected Apps settings.</div><form method="post">${hidden}<label for="email">Admin email</label><input id="email" name="email" type="email" autocomplete="username" required><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required><button type="submit">Authorize and continue</button></form><p class="fine">Your password is used once for Supabase sign-in and is not saved by this site.</p>`;
}

function formPage(oauth: OAuthRequest, clientName: string, status = 200, error?: string) {
  return page(
    "Authorize MCP connection",
    formMarkup(oauth, clientName, error),
    status,
  );
}

export async function GET(request: NextRequest) {
  try {
    const result = await validate(request.nextUrl.searchParams, request);
    if (!result.value || !result.clientName) return page("MCP authorization error", `<h1>Can't connect</h1><p>${htmlEscape(result.error ?? "Invalid authorization request.")}</p>`, 400);
    return formPage(result.value, result.clientName);
  } catch {
    return page("MCP authorization unavailable", "<h1>Authorization unavailable</h1><p>Please try again later.</p>", 503);
  }
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== getPublicOrigin(request)) return new Response("Forbidden", { status: 403 });
  try {
    const form = await request.formData();
    const params = new URLSearchParams();
    for (const key of ["client_id", "redirect_uri", "response_type", "state", "code_challenge", "code_challenge_method", "scope", "resource"]) {
      const value = form.get(key);
      if (typeof value === "string") params.set(key, value);
    }
    const result = await validate(params, request);
    if (!result.value || !result.clientName) return page("MCP authorization error", `<h1>Can't connect</h1><p>${htmlEscape(result.error ?? "Invalid authorization request.")}</p>`, 400);
    const email = form.get("email");
    const password = form.get("password");
    if (typeof email !== "string" || typeof password !== "string" || password.length > 1024) {
      return formPage(result.value, result.clientName, 400, "Enter your admin email and password.");
    }
    const { data, error } = await getAuthClient().auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.user) {
      return formPage(result.value, result.clientName, 401, "Sign-in failed. Check the admin credentials and try again.");
    }
    if (!(await isPortfolioAdmin(data.user.id))) {
      return formPage(result.value, result.clientName, 403, "This MCP connection is limited to portfolio admins.");
    }

    const code = randomToken();
    const { error: insertError } = await getServiceClient().from("mcp_oauth_codes").insert({
      code_hash: hashToken(code),
      client_id: result.value.client_id,
      redirect_uri: result.value.redirect_uri,
      code_challenge: result.value.code_challenge,
      scope: result.value.scope,
      user_id: data.user.id,
      resource: result.value.resource,
      expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    });
    if (insertError) throw insertError;

    const callback = new URL(result.value.redirect_uri);
    callback.searchParams.set("code", code);
    callback.searchParams.set("state", result.value.state);
    callback.searchParams.set("iss", getOAuthIssuer(request));
    // Complete the password submission before navigating to the client's callback.
    return page(
      "Continue to your app",
      `<h1>Portfolio access approved</h1><p>Continue to ${htmlEscape(result.clientName)} to finish connecting your portfolio.</p><a href="${htmlEscape(callback.href)}" rel="noreferrer">Continue to ${htmlEscape(result.clientName)}</a>`,
      200,
      callback,
    );
  } catch {
    return page("MCP authorization unavailable", "<h1>Authorization unavailable</h1><p>Please try again later.</p>", 503);
  }
}
