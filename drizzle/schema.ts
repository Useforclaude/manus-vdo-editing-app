import { int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const reelsProjects = mysqlTable("reelsProjects", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  title: varchar("title", { length: 160 }).notNull(),
  status: mysqlEnum("status", ["draft", "ready", "rendering", "complete", "failed"])
    .default("draft")
    .notNull(),
  outputPreset: mysqlEnum("outputPreset", ["mp4_9_16"]).default("mp4_9_16").notNull(),
  analysisProvider: mysqlEnum("analysisProvider", ["gemini", "claude", "gpt"])
    .default("gemini")
    .notNull(),
  compositionMode: mysqlEnum("compositionMode", ["remotion", "hyperframes"])
    .default("remotion")
    .notNull(),
  sourceCount: int("sourceCount").default(0).notNull(),
  voiceoverName: varchar("voiceoverName", { length: 255 }),
  voiceoverDurationMs: int("voiceoverDurationMs"),
  edlJson: text("edlJson").notNull(),
  timelineJson: text("timelineJson").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const renderJobs = mysqlTable("renderJobs", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  userId: int("userId").notNull(),
  status: mysqlEnum("status", ["queued", "rendering", "complete", "failed"])
    .default("queued")
    .notNull(),
  progress: int("progress").default(0).notNull(),
  stage: varchar("stage", { length: 96 }).default("Queued for render").notNull(),
  compositionMode: mysqlEnum("compositionMode", ["remotion", "hyperframes"]).notNull(),
  outputKey: varchar("outputKey", { length: 512 }),
  outputUrl: text("outputUrl"),
  errorMessage: text("errorMessage"),
  workerId: varchar("workerId", { length: 96 }),
  claimedAt: timestamp("claimedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  completedAt: timestamp("completedAt"),
});

export const renderWorkers = mysqlTable("renderWorkers", {
  id: int("id").autoincrement().primaryKey(),
  workerId: varchar("workerId", { length: 96 }).notNull().unique(),
  label: varchar("label", { length: 128 }).notNull(),
  version: varchar("version", { length: 64 }).notNull(),
  capabilitiesJson: text("capabilitiesJson").notNull(),
  lastSeenAt: timestamp("lastSeenAt").defaultNow().notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const footageAssets = mysqlTable("footageAssets", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  projectId: int("projectId").notNull(),
  filename: varchar("filename", { length: 255 }).notNull(),
  storageKey: varchar("storageKey", { length: 512 }).notNull(),
  storageUrl: text("storageUrl").notNull(),
  contentHash: varchar("contentHash", { length: 96 }),
  durationMs: int("durationMs").notNull(),
  width: int("width"),
  height: int("height"),
  fps: int("fps"),
  status: mysqlEnum("status", ["uploaded", "processing", "analyzed", "failed"])
    .default("uploaded")
    .notNull(),
  analysisJson: text("analysisJson"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const footageSegments = mysqlTable("footageSegments", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  projectId: int("projectId").notNull(),
  footageId: int("footageId").notNull(),
  sourceStartMs: int("sourceStartMs").notNull(),
  sourceEndMs: int("sourceEndMs").notNull(),
  durationMs: int("durationMs").notNull(),
  subject: varchar("subject", { length: 128 }),
  action: varchar("action", { length: 128 }),
  camera: varchar("camera", { length: 128 }),
  shotType: varchar("shotType", { length: 64 }),
  mood: varchar("mood", { length: 96 }),
  environment: varchar("environment", { length: 128 }),
  qualityScore: int("qualityScore").default(0).notNull(),
  analysisJson: text("analysisJson").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const voiceoverAssets = mysqlTable("voiceoverAssets", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  projectId: int("projectId").notNull(),
  label: varchar("label", { length: 255 }).notNull(),
  source: mysqlEnum("source", ["recorded", "uploaded", "tts"]).notNull(),
  storageKey: varchar("storageKey", { length: 512 }).notNull(),
  storageUrl: text("storageUrl").notNull(),
  durationMs: int("durationMs").notNull(),
  language: varchar("language", { length: 16 }),
  transcript: text("transcript"),
  transcriptJson: text("transcriptJson"),
  status: mysqlEnum("status", ["uploaded", "transcribed", "failed"])
    .default("uploaded")
    .notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const reelBatches = mysqlTable("reelBatches", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  projectId: int("projectId").notNull(),
  voiceoverId: int("voiceoverId"),
  label: varchar("label", { length: 160 }).notNull(),
  requestedCount: int("requestedCount").notNull(),
  acceptedCount: int("acceptedCount").default(0).notNull(),
  status: mysqlEnum("status", ["draft", "planning", "review", "queued", "rendering", "complete", "failed"])
    .default("draft")
    .notNull(),
  uniquenessThreshold: int("uniquenessThreshold").default(65).notNull(),
  configurationJson: text("configurationJson").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const batchEditPlans = mysqlTable("batchEditPlans", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  projectId: int("projectId").notNull(),
  batchId: int("batchId").notNull(),
  sequenceNumber: int("sequenceNumber").notNull(),
  status: mysqlEnum("status", ["candidate", "approved", "rejected", "queued", "rendering", "complete", "failed"])
    .default("candidate")
    .notNull(),
  editPlanJson: text("editPlanJson").notNull(),
  segmentSignature: varchar("segmentSignature", { length: 512 }).notNull(),
  openingSignature: varchar("openingSignature", { length: 256 }).notNull(),
  similarityScore: int("similarityScore").default(0).notNull(),
  qualityScore: int("qualityScore").default(0).notNull(),
  rejectReason: text("rejectReason"),
  renderJobId: int("renderJobId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const aiProviderConfigs = mysqlTable("aiProviderConfigs", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  displayName: varchar("displayName", { length: 120 }).notNull(),
  adapterType: mysqlEnum("adapterType", ["openai_compatible", "oauth", "local_bridge", "mcp"]).notNull(),
  protocol: mysqlEnum("protocol", ["openai", "anthropic", "custom"]).default("openai").notNull(),
  baseUrl: varchar("baseUrl", { length: 1024 }),
  credentialCiphertext: text("credentialCiphertext"),
  modelsJson: text("modelsJson").notNull(),
  status: mysqlEnum("status", ["draft", "ready", "requires_oauth", "requires_bridge", "error"]).default("draft").notNull(),
  lastError: text("lastError"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ReelsProject = typeof reelsProjects.$inferSelect;
export type InsertReelsProject = typeof reelsProjects.$inferInsert;
export type RenderJob = typeof renderJobs.$inferSelect;
export type InsertRenderJob = typeof renderJobs.$inferInsert;
export type RenderWorker = typeof renderWorkers.$inferSelect;
export type InsertRenderWorker = typeof renderWorkers.$inferInsert;
export type FootageAsset = typeof footageAssets.$inferSelect;
export type InsertFootageAsset = typeof footageAssets.$inferInsert;
export type FootageSegment = typeof footageSegments.$inferSelect;
export type InsertFootageSegment = typeof footageSegments.$inferInsert;
export type VoiceoverAsset = typeof voiceoverAssets.$inferSelect;
export type InsertVoiceoverAsset = typeof voiceoverAssets.$inferInsert;
export type ReelBatch = typeof reelBatches.$inferSelect;
export type InsertReelBatch = typeof reelBatches.$inferInsert;
export type BatchEditPlan = typeof batchEditPlans.$inferSelect;
export type InsertBatchEditPlan = typeof batchEditPlans.$inferInsert;
export type AiProviderConfig = typeof aiProviderConfigs.$inferSelect;
export type InsertAiProviderConfig = typeof aiProviderConfigs.$inferInsert;
