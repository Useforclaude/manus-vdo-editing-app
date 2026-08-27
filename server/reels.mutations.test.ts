import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultEditPlan, serializeEditPlan } from "../shared/editPlan";
import type { TrpcContext } from "./_core/context";

const dbMocks = vi.hoisted(() => ({
  createReelsProject: vi.fn(), createReelBatch: vi.fn(), createFootageAsset: vi.fn(), createAiProviderConfig: vi.fn(), createBatchEditPlans: vi.fn(),
  getAiProviderConfigWithSecret: vi.fn(), getFootageAssetForUser: vi.fn(), createVoiceoverAsset: vi.fn(), createRenderJob: vi.fn(), getProjectForUser: vi.fn(),
  getReelBatchForUser: vi.fn(), listBatchEditPlans: vi.fn(), listProjectRenderJobs: vi.fn(), listReelBatches: vi.fn(), listFootageAssets: vi.fn(),
  listAnalyzedFootageSegments: vi.fn(), listExistingBatchPlans: vi.fn(), listReelsProjects: vi.fn(), listVoiceoverAssets: vi.fn(), listAiProviderConfigs: vi.fn(),
  saveFootageAnalysis: vi.fn(), completeBatchPlanning: vi.fn(), updateBatchEditPlan: vi.fn(), updateAiProviderConfigStatus: vi.fn(), updateReelsProject: vi.fn(),
}));

vi.mock("./db", () => dbMocks);

const { appRouter } = await import("./routers");

function createContext(): TrpcContext {
  return {
    user: { id: 21, name: "Render Tester", openId: "render-tester", role: "user", createdAt: new Date(), updatedAt: new Date() },
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

function readyFootagePlan() {
  const plan = createDefaultEditPlan();
  plan.voiceover.url = "/manus-storage/voiceover.wav";
  plan.segments.forEach((segment) => { if (segment.source) segment.source.url = `/manus-storage/${segment.source.assetId}.mp4`; });
  return plan;
}

describe("reels project and render queue mutations", () => {
  beforeEach(() => vi.clearAllMocks());

  it("creates a project with a validated default EDL", async () => {
    dbMocks.createReelsProject.mockResolvedValue({ id: 9, title: "Kitchen reveal" });
    const caller = appRouter.createCaller(createContext());

    await expect(caller.reels.create({ title: "Kitchen reveal", analysisProvider: "gemini", compositionMode: "remotion" })).resolves.toMatchObject({ id: 9 });
    expect(dbMocks.createReelsProject).toHaveBeenCalledWith(expect.objectContaining({
      userId: 21, title: "Kitchen reveal", analysisProvider: "gemini", compositionMode: "remotion",
    }));
    expect(JSON.parse(dbMocks.createReelsProject.mock.calls[0][0].edlJson)).toMatchObject({ format: "1080x1920", fps: 30 });
  });

  it("persists the approved EDL and marks the project ready", async () => {
    dbMocks.getProjectForUser.mockResolvedValue({ id: 9 });
    dbMocks.updateReelsProject.mockResolvedValue({ id: 9, status: "ready" });
    const plan = readyFootagePlan();
    const caller = appRouter.createCaller(createContext());

    await expect(caller.reels.updateEditPlan({ id: 9, edl: plan, analysisProvider: "gemini", compositionMode: "remotion" })).resolves.toMatchObject({ status: "ready" });
    expect(dbMocks.updateReelsProject).toHaveBeenCalledWith(9, 21, expect.objectContaining({ status: "ready", edlJson: expect.any(String) }));
    expect(JSON.parse(dbMocks.updateReelsProject.mock.calls[0][2].edlJson)).toMatchObject({ voiceover: { url: "/manus-storage/voiceover.wav" }, format: "1080x1920", fps: 30 });
  });

  it("creates a queued job only after source media and QC are ready", async () => {
    const plan = readyFootagePlan();
    dbMocks.getProjectForUser.mockResolvedValue({ id: 9, status: "ready", edlJson: serializeEditPlan(plan), compositionMode: "remotion" });
    dbMocks.listExistingBatchPlans.mockResolvedValue([]);
    dbMocks.createRenderJob.mockResolvedValue({ id: 41, status: "queued" });
    dbMocks.updateReelsProject.mockResolvedValue({ id: 9, status: "rendering" });
    const caller = appRouter.createCaller(createContext());

    await expect(caller.reels.queueRender({ id: 9 })).resolves.toMatchObject({ id: 41, status: "queued" });
    expect(dbMocks.createRenderJob).toHaveBeenCalledWith(expect.objectContaining({ projectId: 9, userId: 21, compositionMode: "remotion", status: "queued" }));
    expect(dbMocks.updateReelsProject).toHaveBeenCalledWith(9, 21, { status: "rendering" });
  });

  it("blocks a queued render that duplicates a previously saved batch candidate", async () => {
    const plan = readyFootagePlan();
    dbMocks.getProjectForUser.mockResolvedValue({ id: 9, status: "ready", edlJson: serializeEditPlan(plan), compositionMode: "remotion" });
    dbMocks.listExistingBatchPlans.mockResolvedValue([{ editPlanJson: serializeEditPlan(createDefaultEditPlan()) }]);
    const caller = appRouter.createCaller(createContext());

    await expect(caller.reels.queueRender({ id: 9 })).rejects.toMatchObject({ code: "BAD_REQUEST", message: expect.stringContaining("duplicate gate") });
    expect(dbMocks.createRenderJob).not.toHaveBeenCalled();
  });
});
