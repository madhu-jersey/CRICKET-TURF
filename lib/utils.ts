export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export type ApiErrorBody = { error?: { code?: string; message?: string } };

/** fetch wrapper for client components: JSON in/out, typed errors, network failures normalised. */
export async function api<T>(url: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(url, {
      ...rest,
      headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
      cache: "no-store",
    });
  } catch {
    // A request cancelled on purpose (AbortController) is not an offline error. [SEC-67]
    if (rest.signal?.aborted) throw new ApiError("ABORTED", "Request cancelled", 0);
    throw new ApiError("NETWORK", "You seem to be offline. Check your connection and try again.", 0);
  }
  const data = (await res.json().catch(() => ({}))) as T & ApiErrorBody;
  if (rest.signal?.aborted) throw new ApiError("ABORTED", "Request cancelled", 0);
  if (!res.ok) throw new ApiError(data.error?.code ?? "INTERNAL", data.error?.message ?? "Something went wrong. Please try again.", res.status);
  return data;
}

export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number) {
    super(message);
  }
}

export function inr(n: number) {
  return "₹" + n.toLocaleString("en-IN");
}
