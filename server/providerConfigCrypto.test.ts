import { describe, expect, it } from "vitest";
import { decryptProviderSecret, encryptProviderSecret } from "./providerConfigCrypto";

describe("provider credentials", () => {
  it("encrypts and restores a credential only with the server key", () => {
    const value = JSON.stringify({ apiKey: "sk-test", headers: { "X-Provider-Key": "abc" } });
    const encrypted = encryptProviderSecret(value);
    expect(encrypted).not.toContain("sk-test");
    expect(decryptProviderSecret(encrypted)).toBe(value);
  });
});
