import type { z } from "zod";
import { listQuery, pathId, fieldErrors } from "@/domain/schemas";
import { classify, Refusal } from "./errors";

export function parseId(id: unknown) {
  const parsed = pathId.safeParse(id);
  if (!parsed.success)
    throw new Refusal(400, "INVALID_ID", "Use a positive numeric request ID.");
  return parsed.data;
}
export function criteria(req: Request) {
  const url = new URL(req.url);
  const params = url.searchParams;
  try {
    // Next may already have replaced malformed UTF-8 with U+FFFD.
    if (decodeURIComponent(url.search).includes("\uFFFD")) throw Error();
  } catch {
    throw new Refusal(400, "INVALID_QUERY", "Check the URL encoding.");
  }
  if (new Set(params.keys()).size !== params.size)
    throw new Refusal(400, "INVALID_QUERY", "Use each parameter once.");
  const parsed = listQuery.safeParse(Object.fromEntries(params));
  if (!parsed.success)
    throw new Refusal(
      400,
      "INVALID_QUERY",
      "Check the " +
        String(parsed.error.issues[0].path[0] ?? "query") +
        " parameter.",
    );
  return parsed.data;
}
type Context = { params: Promise<Record<string, string | string[]>> };
type Handler = (req: Request, ctx: Context) => Promise<Response>;
export function endpoint(
  methods: Record<string, Handler>,
  collection = false,
): Handler {
  const allow = [
    ...Object.keys(methods),
    ...("GET" in methods ? ["HEAD"] : []),
    "OPTIONS",
  ].join(", ");
  return async (req, ctx) => {
    const headers = new Headers({ "Cache-Control": "no-store" });
    const head = req.method === "HEAD";
    try {
      if (!Object.keys(methods).length)
        throw new Refusal(404, "ROUTE_NOT_FOUND", "Unknown API route.");
      if (req.method === "OPTIONS") {
        headers.set("Allow", allow);
        return new Response(null, { status: 204, headers });
      }
      const handler = methods[head ? "GET" : req.method];
      if (!handler) {
        headers.set("Allow", allow);
        throw new Refusal(
          405,
          "METHOD_NOT_ALLOWED",
          "Method not allowed. Use " + allow + ".",
        );
      }
      const { search } = new URL(req.url);
      if (
        Buffer.byteLength(search) > 2048 ||
        (search && !(collection && (head || req.method === "GET")))
      )
        throw new Refusal(
          400,
          "INVALID_QUERY",
          "Check the query parameters and length.",
        );
      const response = await handler(req, ctx);
      response.headers.set("Cache-Control", "no-store");
      return head
        ? new Response(null, {
            headers: response.headers,
            status: response.status,
          })
        : response;
    } catch (error) {
      const { code, message, status, fields } = classify(error);
      if (status === 500) {
        const id = crypto.randomUUID();
        headers.set("X-Request-Id", id);
        console.error("Unexpected API failure", id);
      }
      return head
        ? new Response(null, { status, headers })
        : Response.json(
            { error: { code, message, fields } },
            { status, headers },
          );
    }
  };
}

async function readBytes(req: Request) {
  const limit = 32768;
  const tooLarge = new Refusal(
    413,
    "PAYLOAD_TOO_LARGE",
    "Keep the request under 32 KiB.",
  );
  if (Number(req.headers.get("content-length")) > limit) throw tooLarge;
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = req.body?.getReader();
  if (reader)
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        void reader.cancel().catch(() => {});
        throw tooLarge;
      }
      parts.push(value);
    }
  return Buffer.concat(parts);
}
export async function emptyBody(req: Request) {
  if ((await readBytes(req)).length)
    throw new Refusal(422, "VALIDATION_ERROR", "Send DELETE without a body.");
}
export async function input<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  if (
    !/^application\/json(?:\s*;\s*charset=(?:"[^"]+"|[\w-]+))?$/i.test(
      req.headers.get("content-type") ?? "",
    )
  )
    throw new Refusal(415, "UNSUPPORTED_MEDIA_TYPE", "Use application/json.");
  const bytes = await readBytes(req);
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new Refusal(400, "MALFORMED_JSON", "Send a valid UTF-8 JSON body.");
  }
  const result = schema.safeParse(value);
  if (!result.success) {
    const fields = fieldErrors(result.error);
    throw new Refusal(
      422,
      "VALIDATION_ERROR",
      Object.values(fields)[0][0],
      fields,
    );
  }
  return result.data;
}
