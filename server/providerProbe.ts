import { URL } from "node:url";

export type ProviderCredential = { apiKey: string; headers: Record<string, string> };

export function publicHttpsUrl(value: string) {
  const parsed = new URL(value);
  const isPrivateHost = parsed.hostname === "localhost" || parsed.hostname.endsWith(".local") || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(parsed.hostname);
  if (parsed.protocol !== "https:" || isPrivateHost) throw new Error("Provider endpoint must be a public HTTPS URL.");
  return parsed;
}

export async function probeOpenAICompatibleProvider(baseUrl: string, credential: ProviderCredential) {
  const endpoint = publicHttpsUrl(baseUrl);
  const modelsUrl = new URL("models", endpoint.toString().endsWith("/") ? endpoint.toString() : `${endpoint.toString()}/`);
  const headers = new Headers(credential.headers);
  if (credential.apiKey && !headers.has("authorization")) headers.set("authorization", `Bearer ${credential.apiKey}`);
  const response = await fetch(modelsUrl, { method: "GET", headers, signal: AbortSignal.timeout(12_000) });
  const payload = await response.json().catch(() => ({})) as { data?: Array<{ id?: string }>; error?: { message?: string } | string };
  if (!response.ok) throw new Error(typeof payload.error === "string" ? payload.error : payload.error?.message || `Provider returned HTTP ${response.status}`);
  return (payload.data ?? []).flatMap((model) => model.id ? [model.id] : []).slice(0, 50);
}
