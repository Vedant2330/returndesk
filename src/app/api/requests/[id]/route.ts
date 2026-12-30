import { parseId, endpoint, input, emptyBody } from "@/server/http";
import { detail } from "@/server/queries";
import { correct, remove } from "@/server/requests";
import { edit } from "@/domain/schemas";
const route = endpoint({
  GET: async (_, ctx) =>
    Response.json({ data: await detail(parseId((await ctx.params).id)) }),
  PATCH: async (req, ctx) =>
    Response.json({
      data: await correct(
        parseId((await ctx.params).id),
        await input(req, edit),
      ),
    }),
  DELETE: async (req, ctx) => {
    const id = parseId((await ctx.params).id);
    await emptyBody(req);
    await remove(id);
    return new Response(null, { status: 204 });
  },
});
export {
  route as GET,
  route as HEAD,
  route as POST,
  route as PUT,
  route as PATCH,
  route as DELETE,
  route as OPTIONS,
};
