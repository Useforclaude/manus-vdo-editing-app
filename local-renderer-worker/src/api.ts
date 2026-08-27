import { createTRPCProxyClient, httpBatchLink } from "@trpc/client";
import superjson from "superjson";

export function createControlPlaneClient(baseUrl: string): any {
  return createTRPCProxyClient<any>({
    links: [httpBatchLink({ url: new URL("/api/trpc", baseUrl).toString(), transformer: superjson })],
  }) as any;
}

export async function uploadMp4(uploadUrl: string, outputPath: string) {
  const bytes = await (await import("node:fs/promises")).readFile(outputPath);
  const response = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": "video/mp4" },
    body: bytes,
  });
  if (!response.ok) throw new Error(`Output upload failed (${response.status}).`);
}
