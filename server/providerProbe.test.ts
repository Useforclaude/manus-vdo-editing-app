import { describe, expect, it } from "vitest";
import { probeOpenAICompatibleProvider } from "./providerProbe";

describe("provider endpoint guard", () => {
  it("rejects local and insecure endpoints before an outbound request", async () => {
    await expect(probeOpenAICompatibleProvider("http://localhost:4000/v1", { apiKey: "test", headers: {} })).rejects.toThrow("public HTTPS");
    await expect(probeOpenAICompatibleProvider("https://127.0.0.1/v1", { apiKey: "test", headers: {} })).rejects.toThrow("public HTTPS");
  });
});
