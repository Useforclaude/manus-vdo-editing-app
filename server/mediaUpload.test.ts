import { describe, expect, it } from "vitest";
import { parseMediaUploadInput, sanitizeMediaFilename } from "./mediaUpload";

describe("media upload proxy input", () => {
  it("keeps upload keys path-safe", () => {
    expect(sanitizeMediaFilename("../../my clip?.mp4")).toBe("my clip_.mp4");
  });

  it("accepts a supported upload kind and valid project ID", () => {
    const req = { query: { projectId: "7", kind: "footage" }, headers: { "x-upload-filename": "clip.mp4" } } as any;
    expect(parseMediaUploadInput(req)).toEqual({ projectId: 7, kind: "footage", filename: "clip.mp4" });
  });

  it("rejects a missing filename or unsupported kind", () => {
    expect(() => parseMediaUploadInput({ query: { projectId: "7", kind: "image" }, headers: {} } as any)).toThrow("Unsupported media kind");
    expect(() => parseMediaUploadInput({ query: { projectId: "7", kind: "footage" }, headers: {} } as any)).toThrow("Missing upload filename");
  });
});
