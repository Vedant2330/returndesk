import type { Problem } from "@/domain/types";
export class ApiError extends Error {
  constructor(public problem: Problem) {
    super(problem.message);
  }
}
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  try {
    const response = await fetch("/api/requests" + path, {
      method,
      signal,
      cache: "no-store",
      ...(body !== undefined
        ? {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    });
    if (response.status === 204) return undefined as T;
    const result = await response.json();
    if (!response.ok && typeof result?.error?.message === "string")
      throw new ApiError(result.error);
    if (!response.ok || !result?.data) throw Error();
    return result;
  } catch (error) {
    if (error instanceof ApiError || signal?.aborted) throw error;
    throw new ApiError({
      code: "NETWORK",
      message:
        method === "GET"
          ? "Couldn’t load requests. Check your connection and retry."
          : "Couldn’t confirm the result. Check the latest record before trying again.",
    });
  }
}
