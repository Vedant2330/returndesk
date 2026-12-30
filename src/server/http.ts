import { listQuery, pathId } from "@/domain/schemas";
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
    if (decodeURIComponent(url.search).includes("�")) throw Error();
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
