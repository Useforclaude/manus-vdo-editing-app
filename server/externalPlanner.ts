import { z } from "zod";
import { decryptProviderSecret } from "./providerConfigCrypto";
import { publicHttpsUrl } from "./providerProbe";

const creativeBriefSchema = z.object({
  titles: z.array(z.object({ eyebrow: z.string().max(80), headline: z.string().min(1).max(100) })).min(1).max(16),
  captions: z.array(z.string().min(1).max(260)).min(1).max(32),
});

export type CreativeBrief = z.infer<typeof creativeBriefSchema>;

type Config = { adapterType: string; protocol: string; baseUrl: string | null; credentialCiphertext: string | null; modelsJson: string };

export async function createExternalCreativeBrief(config: Config, context: { transcript: string; sourceSummaries: string[]; count: number }) {
  if (!config.baseUrl || !config.credentialCiphertext || !["openai_compatible", "oauth"].includes(config.adapterType) || config.protocol !== "openai") throw new Error("The selected AI connection must be a ready OpenAI-compatible API or OAuth provider.");
  const credential = JSON.parse(decryptProviderSecret(config.credentialCiphertext)) as { apiKey?: string; headers?: Record<string, string> };
  const configuredModels = JSON.parse(config.modelsJson) as Array<{ id?: string }>;
  const model = configuredModels.find((entry) => entry.id)?.id;
  if (!model) throw new Error("The selected AI connection has no configured model ID.");
  const base = publicHttpsUrl(config.baseUrl).toString();
  const endpoint = new URL("chat/completions", base.endsWith("/") ? base : `${base}/`);
  const headers = new Headers(credential.headers ?? {});
  headers.set("content-type", "application/json");
  if (credential.apiKey && !headers.has("authorization")) headers.set("authorization", `Bearer ${credential.apiKey}`);
  const response = await fetch(endpoint, {
    method: "POST", headers, signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({ model, temperature: 0.85, response_format: { type: "json_object" }, messages: [
      { role: "system", content: "You are an expert vertical-video editor. Return only JSON with titles and captions. Do not claim footage contains events not included in the source summaries." },
      { role: "user", content: JSON.stringify({ task: `Create creative directions for ${Math.min(context.count, 16)} unique 9:16 animal-reel variants.`, voiceoverTranscript: context.transcript, sourceSummaries: context.sourceSummaries }) },
    ] }),
  });
  const body = await response.json().catch(() => ({})) as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } | string };
  if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : body.error?.message || `Provider returned HTTP ${response.status}`);
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new Error("Provider returned no creative direction.");
  return creativeBriefSchema.parse(JSON.parse(content));
}
