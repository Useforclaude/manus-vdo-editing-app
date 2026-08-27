import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

function createPublicContext(): TrpcContext {
  return {
    user: null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

describe("renderer.handshake", () => {
  it("accepts a worker using the configured shared secret", async () => {
    const secret = process.env.RENDERER_WORKER_SECRET;
    expect(secret).toBeTruthy();

    const caller = appRouter.createCaller(createPublicContext());
    const result = await caller.renderer.handshake({ workerSecret: secret! });

    expect(result.connected).toBe(true);
    expect(result.serverTime).toEqual(expect.any(Number));
  });

  it("rejects a worker using an invalid shared secret", async () => {
    const caller = appRouter.createCaller(createPublicContext());

    await expect(caller.renderer.handshake({ workerSecret: "incorrect-shared-secret" }))
      .rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});
