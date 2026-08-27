import { createHmac, timingSafeEqual } from "node:crypto";

export function isWorkerAuthorized(candidate: string) {
  const expected = process.env.RENDERER_WORKER_SECRET;
  if (!expected || !candidate) return false;
  const expectedBuffer = Buffer.from(expected);
  const candidateBuffer = Buffer.from(candidate);
  if (expectedBuffer.length !== candidateBuffer.length) return false;
  return timingSafeEqual(expectedBuffer, candidateBuffer);
}

export function createWorkerSignature(message: string) {
  const secret = process.env.RENDERER_WORKER_SECRET;
  if (!secret) throw new Error("RENDERER_WORKER_SECRET is not configured.");
  return createHmac("sha256", secret).update(message).digest("hex");
}

export function isWorkerSignatureValid(message: string, signature: string) {
  if (!signature) return false;
  const expected = Buffer.from(createWorkerSignature(message));
  const received = Buffer.from(signature);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
