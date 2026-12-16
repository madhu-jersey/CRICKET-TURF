/**
 * Which platform the server is running on. Cloudflare Workers identify themselves through
 * navigator.userAgent; everything else (Node on Vercel, local dev, tests) is "node".
 */
export function onCloudflare(): boolean {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
}

type CfEnv = { HYPERDRIVE?: { connectionString: string }; IMAGES?: ImagesBinding };
type CfCtx = { env: CfEnv; ctx: object };

/** Minimal shape of the Cloudflare Images binding used for gallery uploads. */
export type ImagesBinding = {
  info(stream: ReadableStream<Uint8Array>): Promise<{ format: string; fileSize?: number; width?: number; height?: number }>;
  input(stream: ReadableStream<Uint8Array>): {
    transform(t: Record<string, unknown>): { output(o: { format: string; quality?: number }): Promise<{ response(): Response }> };
  };
};

/** The current request's Cloudflare bindings and execution context (Workers only). */
export async function cloudflareContext(): Promise<CfCtx> {
  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  return getCloudflareContext({ async: true }) as unknown as Promise<CfCtx>;
}
