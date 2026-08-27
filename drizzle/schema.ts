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
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  completedAt: timestamp("completedAt"),
});

export type ReelsProject = typeof reelsProjects.$inferSelect;
export type InsertReelsProject = typeof reelsProjects.$inferInsert;
export type RenderJob = typeof renderJobs.$inferSelect;
export type InsertRenderJob = typeof renderJobs.$inferInsert;
