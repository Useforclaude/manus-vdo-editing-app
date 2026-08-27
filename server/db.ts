import { and, desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertRenderJob,
  InsertReelsProject,
  InsertUser,
  InsertRenderWorker,
  InsertReelBatch,
  InsertFootageAsset,
  InsertVoiceoverAsset,
  InsertFootageSegment,
  InsertAiProviderConfig,
  InsertBatchEditPlan,
  aiProviderConfigs,
  batchEditPlans,
  footageAssets,
  footageSegments,
  reelBatches,
  renderJobs,
  renderWorkers,
  voiceoverAssets,
  reelsProjects,
  users,
} from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function listReelsProjects(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(reelsProjects).where(eq(reelsProjects.userId, userId)).orderBy(desc(reelsProjects.updatedAt));
}

export async function getProjectForUser(projectId: number, userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const results = await db.select().from(reelsProjects)
    .where(eq(reelsProjects.id, projectId))
    .limit(1);
  const project = results[0];
  return project?.userId === userId ? project : undefined;
}

export async function createReelsProject(project: InsertReelsProject) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  const result = await db.insert(reelsProjects).values(project);
  return { id: Number(result[0].insertId) };
}

export async function updateReelsProject(
  projectId: number,
  userId: number,
  values: Partial<Omit<InsertReelsProject, "id" | "userId" | "createdAt">>,
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  const project = await getProjectForUser(projectId, userId);
  if (!project) return undefined;
  await db.update(reelsProjects).set({ ...values, updatedAt: new Date() }).where(eq(reelsProjects.id, projectId));
  return getProjectForUser(projectId, userId);
}

export async function createRenderJob(job: InsertRenderJob) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  const result = await db.insert(renderJobs).values(job);
  return { id: Number(result[0].insertId) };
}

export async function listProjectRenderJobs(projectId: number, userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(renderJobs)
    .where(eq(renderJobs.projectId, projectId))
    .orderBy(desc(renderJobs.createdAt));
}

export async function upsertRenderWorker(worker: InsertRenderWorker) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  await db.insert(renderWorkers).values(worker).onDuplicateKeyUpdate({
    set: {
      label: worker.label,
      version: worker.version,
      capabilitiesJson: worker.capabilitiesJson,
      lastSeenAt: new Date(),
    },
  });
  return getRenderWorker(worker.workerId);
}

export async function getRenderWorker(workerId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(renderWorkers).where(eq(renderWorkers.workerId, workerId)).limit(1);
  return rows[0];
}

export async function getLatestRenderWorker() {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(renderWorkers).orderBy(desc(renderWorkers.lastSeenAt)).limit(1);
  return rows[0];
}

export async function claimNextRenderJob(workerId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  const rows = await db.select({ job: renderJobs, project: reelsProjects })
    .from(renderJobs)
    .innerJoin(reelsProjects, eq(renderJobs.projectId, reelsProjects.id))
    .where(eq(renderJobs.status, "queued"))
    .orderBy(renderJobs.createdAt)
    .limit(1);
  const candidate = rows[0];
  if (!candidate) return undefined;

  const updateResult = await db.update(renderJobs).set({
    status: "rendering",
    progress: 3,
    stage: "Preparing composition",
    workerId,
    claimedAt: new Date(),
  }).where(and(eq(renderJobs.id, candidate.job.id), eq(renderJobs.status, "queued")));
  if (!Number(updateResult[0].affectedRows)) return undefined;
  await db.update(reelsProjects).set({ status: "rendering", updatedAt: new Date() }).where(eq(reelsProjects.id, candidate.project.id));
  return candidate;
}

export async function updateRenderProgress(jobId: number, workerId: string, progress: number, stage: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  await db.update(renderJobs).set({ progress, stage }).where(and(eq(renderJobs.id, jobId), eq(renderJobs.workerId, workerId), eq(renderJobs.status, "rendering")));
}

export async function getRenderJobForWorker(jobId: number, workerId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(renderJobs)
    .where(and(eq(renderJobs.id, jobId), eq(renderJobs.workerId, workerId), eq(renderJobs.status, "rendering")))
    .limit(1);
  return rows[0];
}

export async function completeRenderJob(jobId: number, workerId: string, outputKey: string, outputUrl: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  const jobs = await db.select().from(renderJobs).where(and(eq(renderJobs.id, jobId), eq(renderJobs.workerId, workerId))).limit(1);
  const job = jobs[0];
  if (!job) return false;
  await db.update(renderJobs).set({ status: "complete", progress: 100, stage: "MP4 ready", outputKey, outputUrl, completedAt: new Date() }).where(eq(renderJobs.id, jobId));
  await db.update(reelsProjects).set({ status: "complete", updatedAt: new Date() }).where(eq(reelsProjects.id, job.projectId));
  return true;
}

export async function failRenderJob(jobId: number, workerId: string, errorMessage: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  const jobs = await db.select().from(renderJobs).where(and(eq(renderJobs.id, jobId), eq(renderJobs.workerId, workerId))).limit(1);
  const job = jobs[0];
  if (!job) return false;
  await db.update(renderJobs).set({ status: "failed", stage: "Render failed", errorMessage, completedAt: new Date() }).where(eq(renderJobs.id, jobId));
  await db.update(reelsProjects).set({ status: "failed", updatedAt: new Date() }).where(eq(reelsProjects.id, job.projectId));
  return true;
}

export async function createReelBatch(batch: InsertReelBatch) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  const result = await db.insert(reelBatches).values(batch);
  return { id: Number(result[0].insertId) };
}

export async function listReelBatches(projectId: number, userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(reelBatches)
    .where(and(eq(reelBatches.projectId, projectId), eq(reelBatches.userId, userId)))
    .orderBy(desc(reelBatches.createdAt));
}

export async function createFootageAsset(asset: InsertFootageAsset) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  const result = await db.insert(footageAssets).values(asset);
  return { id: Number(result[0].insertId) };
}

export async function listFootageAssets(projectId: number, userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(footageAssets)
    .where(and(eq(footageAssets.projectId, projectId), eq(footageAssets.userId, userId)))
    .orderBy(desc(footageAssets.createdAt));
}

export async function getFootageAssetForUser(id: number, projectId: number, userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(footageAssets)
    .where(and(eq(footageAssets.id, id), eq(footageAssets.projectId, projectId), eq(footageAssets.userId, userId)))
    .limit(1);
  return rows[0];
}

export async function saveFootageAnalysis(footageId: number, projectId: number, userId: number, analysisJson: string, segments: InsertFootageSegment[]) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  await db.delete(footageSegments).where(and(eq(footageSegments.footageId, footageId), eq(footageSegments.projectId, projectId), eq(footageSegments.userId, userId)));
  await db.insert(footageSegments).values(segments);
  await db.update(footageAssets).set({ status: "analyzed", analysisJson }).where(and(eq(footageAssets.id, footageId), eq(footageAssets.projectId, projectId), eq(footageAssets.userId, userId)));
}

export async function createVoiceoverAsset(asset: InsertVoiceoverAsset) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  const result = await db.insert(voiceoverAssets).values(asset);
  return { id: Number(result[0].insertId) };
}

export async function listVoiceoverAssets(projectId: number, userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(voiceoverAssets)
    .where(and(eq(voiceoverAssets.projectId, projectId), eq(voiceoverAssets.userId, userId)))
    .orderBy(desc(voiceoverAssets.createdAt));
}

export async function listAiProviderConfigs(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select({
    id: aiProviderConfigs.id, userId: aiProviderConfigs.userId, displayName: aiProviderConfigs.displayName,
    adapterType: aiProviderConfigs.adapterType, protocol: aiProviderConfigs.protocol, baseUrl: aiProviderConfigs.baseUrl,
    modelsJson: aiProviderConfigs.modelsJson, status: aiProviderConfigs.status, lastError: aiProviderConfigs.lastError,
    createdAt: aiProviderConfigs.createdAt, updatedAt: aiProviderConfigs.updatedAt,
  }).from(aiProviderConfigs).where(eq(aiProviderConfigs.userId, userId)).orderBy(desc(aiProviderConfigs.updatedAt));
}

export async function createAiProviderConfig(config: InsertAiProviderConfig) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  const result = await db.insert(aiProviderConfigs).values(config);
  return { id: Number(result[0].insertId) };
}

export async function getAiProviderConfigWithSecret(id: number, userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(aiProviderConfigs).where(and(eq(aiProviderConfigs.id, id), eq(aiProviderConfigs.userId, userId))).limit(1);
  return rows[0];
}

export async function updateAiProviderConfigStatus(id: number, userId: number, status: "draft" | "ready" | "requires_oauth" | "requires_bridge" | "error", lastError?: string | null) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  await db.update(aiProviderConfigs).set({ status, lastError: lastError ?? null, updatedAt: new Date() })
    .where(and(eq(aiProviderConfigs.id, id), eq(aiProviderConfigs.userId, userId)));
}

export async function listAnalyzedFootageSegments(projectId: number, userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select({
    id: footageSegments.id, footageId: footageSegments.footageId, sourceStartMs: footageSegments.sourceStartMs,
    sourceEndMs: footageSegments.sourceEndMs, durationMs: footageSegments.durationMs, subject: footageSegments.subject,
    action: footageSegments.action, camera: footageSegments.camera, shotType: footageSegments.shotType,
    mood: footageSegments.mood, qualityScore: footageSegments.qualityScore, filename: footageAssets.filename,
    storageUrl: footageAssets.storageUrl,
  }).from(footageSegments).innerJoin(footageAssets, eq(footageSegments.footageId, footageAssets.id))
    .where(and(eq(footageSegments.projectId, projectId), eq(footageSegments.userId, userId)))
    .orderBy(desc(footageSegments.qualityScore), footageSegments.id);
}

export async function listExistingBatchPlans(projectId: number, userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select({ editPlanJson: batchEditPlans.editPlanJson }).from(batchEditPlans)
    .where(and(eq(batchEditPlans.projectId, projectId), eq(batchEditPlans.userId, userId)))
    .orderBy(desc(batchEditPlans.createdAt));
}

export async function getReelBatchForUser(batchId: number, projectId: number, userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(reelBatches)
    .where(and(eq(reelBatches.id, batchId), eq(reelBatches.projectId, projectId), eq(reelBatches.userId, userId)))
    .limit(1);
  return rows[0];
}

export async function listBatchEditPlans(batchId: number, projectId: number, userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(batchEditPlans)
    .where(and(eq(batchEditPlans.batchId, batchId), eq(batchEditPlans.projectId, projectId), eq(batchEditPlans.userId, userId)))
    .orderBy(batchEditPlans.sequenceNumber);
}

export async function updateBatchEditPlan(candidateId: number, projectId: number, userId: number, editPlanJson: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  const result = await db.update(batchEditPlans).set({ editPlanJson, status: "approved" })
    .where(and(eq(batchEditPlans.id, candidateId), eq(batchEditPlans.projectId, projectId), eq(batchEditPlans.userId, userId)));
  return Number(result[0].affectedRows) > 0;
}

export async function createBatchEditPlans(plans: InsertBatchEditPlan[]) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  if (!plans.length) return;
  await db.insert(batchEditPlans).values(plans);
}

export async function completeBatchPlanning(batchId: number, userId: number, acceptedCount: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available.");
  await db.update(reelBatches).set({ acceptedCount, status: "review", updatedAt: new Date() })
    .where(and(eq(reelBatches.id, batchId), eq(reelBatches.userId, userId)));
}
