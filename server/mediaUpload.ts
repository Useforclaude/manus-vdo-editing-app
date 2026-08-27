import type { Express, Request, Response } from "express";
import { Readable, Transform } from "node:stream";
import { getProjectForUser } from "./db";
import { sdk } from "./_core/sdk";
import { storageCreateUploadUrl } from "./storage";

const MAX_MEDIA_BYTES = 1024 * 1024 * 1024;
const MEDIA_KINDS = ["footage", "voiceover"] as const;
type MediaKind = (typeof MEDIA_KINDS)[number];

export function sanitizeMediaFilename(value: string) {
  const basename = value.split(/[\\/]/).at(-1)?.trim() || "upload.bin";
  return basename.replace(/[^\w.() -]+/g, "_").slice(0, 180) || "upload.bin";
}

export function parseMediaUploadInput(req: Request) {
  const projectId = Number(req.query.projectId);
  const kind = req.query.kind;
  const filename = String(req.headers["x-upload-filename"] || "");
  if (!Number.isSafeInteger(projectId) || projectId < 1) throw new Error("Invalid project ID.");
  if (!MEDIA_KINDS.includes(kind as MediaKind)) throw new Error("Unsupported media kind.");
  if (!filename.trim()) throw new Error("Missing upload filename.");
  return { projectId, kind: kind as MediaKind, filename };
}

function isAllowedMime(kind: MediaKind, mimeType: string) {
  return kind === "footage" ? mimeType.startsWith("video/") : mimeType.startsWith("audio/");
}

function streamWithLimit(req: Request) {
  let byteCount = 0;
  const limiter = new Transform({
    transform(chunk, _encoding, callback) {
      byteCount += chunk.length;
      if (byteCount > MAX_MEDIA_BYTES) callback(new Error("File is larger than the 1 GB upload limit."));
      else callback(null, chunk);
    },
  });
  req.pipe(limiter);
  return limiter;
}

export function registerMediaUpload(app: Express) {
  app.post("/api/media-upload", async (req: Request, res: Response) => {
    try {
      let user;
      try {
        user = await sdk.authenticateRequest(req);
      } catch {
        res.status(401).json({ error: "Please sign in before uploading media." });
        return;
      }
      if (!user) {
        res.status(401).json({ error: "Please sign in before uploading media." });
        return;
      }
      const { projectId, kind, filename } = parseMediaUploadInput(req);
      const project = await getProjectForUser(projectId, user.id);
      if (!project) {
        res.status(404).json({ error: "Project not found." });
        return;
      }

      const mimeType = req.header("content-type")?.split(";")[0].trim() || "application/octet-stream";
      if (!isAllowedMime(kind, mimeType)) {
        res.status(415).json({ error: `Expected ${kind === "footage" ? "video" : "audio"} media content.` });
        return;
      }
      const declaredLength = Number(req.header("content-length") || 0);
      if (declaredLength > MAX_MEDIA_BYTES) {
        res.status(413).json({ error: "File is larger than the 1 GB upload limit." });
        return;
      }

      const target = await storageCreateUploadUrl(`${kind}/${projectId}/${user.id}/${sanitizeMediaFilename(filename)}`);
      const body = Readable.toWeb(streamWithLimit(req)) as unknown as BodyInit;
      const storageResponse = await fetch(target.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": mimeType },
        body,
        duplex: "half",
      } as RequestInit & { duplex: "half" });
      if (!storageResponse.ok) {
        const bodyText = await storageResponse.text().catch(() => "");
        console.error(`[MediaUpload] storage rejected upload: ${storageResponse.status} ${bodyText.slice(0, 300)}`);
        res.status(502).json({ error: "Storage service rejected the upload." });
        return;
      }
      res.status(201).json({ key: target.key, storageUrl: target.storageUrl });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Upload failed.";
      console.error("[MediaUpload] failed:", message);
      res.status(message.includes("1 GB") ? 413 : 500).json({ error: message });
    }
  });
}
