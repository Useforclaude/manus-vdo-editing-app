import { describe, expect, it } from "vitest";
import { createWorkerSignature, isWorkerSignatureValid } from "./workerAuth";

describe("renderer worker payload signing", () => {
  it("validates an HMAC signature created from the configured shared secret", () => {
    const message = "complete:worker-01:8:render-output/8.mp4:/manus-storage/render-output/8.mp4:123456";
    expect(isWorkerSignatureValid(message, createWorkerSignature(message))).toBe(true);
  });

  it("rejects a signature when the completion data is altered", () => {
    const message = "complete:worker-01:8:render-output/8.mp4:/manus-storage/render-output/8.mp4:123456";
    expect(isWorkerSignatureValid(`${message}-tampered`, createWorkerSignature(message))).toBe(false);
  });
});
