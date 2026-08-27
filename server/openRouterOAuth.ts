import type { Express, Request, Response } from "express";
import { createHash, randomBytes } from "node:crypto";
import { createAiProviderConfig } from "./db";
import { decryptProviderSecret, encryptProviderSecret } from "./providerConfigCrypto";

const COOKIE_NAME = "frameflow_openrouter_oauth";
const CALLBACK_PATH = "/api/integrations/openrouter/callback";

type OAuthCookie = { userId: number; state: string; verifier: string; origin: string; createdAt: number };

function base64urlHash(value: string) {
  return createHash("sha256").update(value).digest("base64url");
}

function publicOrigin(req: Request) {
  return `${req.protocol}://${req.get("host")}`;
}

export function createOpenRouterAuthorization(req: Request, userId: number) {
  const origin = publicOrigin(req);
  const state = randomBytes(24).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const callbackUrl = `${origin}${CALLBACK_PATH}`;
  const authorizeUrl = new URL("https://openrouter.ai/auth");
  authorizeUrl.searchParams.set("callback_url", callbackUrl);
  authorizeUrl.searchParams.set("code_challenge", base64urlHash(verifier));
  authorizeUrl.searchParams.set("code_challenge_method", "S256");
  authorizeUrl.searchParams.set("state", state);
  return { authorizeUrl: authorizeUrl.toString(), cookie: encryptProviderSecret(JSON.stringify({ userId, state, verifier, origin, createdAt: Date.now() } satisfies OAuthCookie)) };
}

export function registerOpenRouterOAuth(app: Express) {
  app.get(CALLBACK_PATH, async (req, res) => {
    try {
      const code = typeof req.query.code === "string" ? req.query.code : "";
      const state = typeof req.query.state === "string" ? req.query.state : "";
      const packed = req.cookies?.[COOKIE_NAME];
      if (!code || !state || typeof packed !== "string") throw new Error("OAuth callback is missing its protected session state.");
      const stateData = JSON.parse(decryptProviderSecret(packed)) as OAuthCookie;
      if (stateData.state !== state || Date.now() - stateData.createdAt > 10 * 60 * 1000) throw new Error("OAuth session expired. Start the connection again.");
      const exchange = await fetch("https://openrouter.ai/api/v1/auth/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, code_verifier: stateData.verifier, code_challenge_method: "S256" }),
      });
      const payload = await exchange.json() as { key?: string; error?: string };
      if (!exchange.ok || !payload.key) throw new Error(payload.error || "OpenRouter did not return an API key.");
      await createAiProviderConfig({
        userId: stateData.userId, displayName: "OpenRouter OAuth", adapterType: "oauth", protocol: "openai",
        baseUrl: "https://openrouter.ai/api/v1", credentialCiphertext: encryptProviderSecret(JSON.stringify({ apiKey: payload.key, headers: {} })),
        modelsJson: JSON.stringify([]), status: "ready",
      });
      res.clearCookie(COOKIE_NAME, { path: CALLBACK_PATH });
      res.redirect(`${stateData.origin}/settings/ai?oauth=openrouter-connected`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "OAuth connection failed.";
      res.status(400).redirect(`/settings/ai?oauth_error=${encodeURIComponent(message)}`);
    }
  });
}

export function setOpenRouterOAuthCookie(res: Response, value: string) {
  res.cookie(COOKIE_NAME, value, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 10 * 60 * 1000, path: CALLBACK_PATH });
}
