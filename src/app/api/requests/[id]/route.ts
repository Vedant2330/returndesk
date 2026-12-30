import { parseId, endpoint } from "@/server/http";
import { detail } from "@/server/queries";
const route = endpoint({
  GET: async (_, ctx) =>
    Response.json({ data: await detail(parseId((await ctx.params).id)) }),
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
