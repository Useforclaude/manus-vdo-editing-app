import { describe, expect, it } from "vitest";
import { createOpenRouterAuthorization } from "./openRouterOAuth";

describe("OpenRouter OAuth PKCE", () => {
  it("creates an S256 authorization request with an application callback", () => {
    const request = { protocol: "https", get: (key: string) => key === "host" ? "studio.example.com" : undefined } as never;
    const result = createOpenRouterAuthorization(request, 17);
    const url = new URL(result.authorizeUrl);
    expect(url.origin).toBe("https://openrouter.ai");
    expect(url.searchParams.get("callback_url")).toBe("https://studio.example.com/api/integrations/openrouter/callback");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("state")).toBeTruthy();
  });
});
