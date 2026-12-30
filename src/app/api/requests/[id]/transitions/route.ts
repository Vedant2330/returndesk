import { parseId, endpoint, input } from "@/server/http";
import { move } from "@/server/requests";
import { transition } from "@/domain/schemas";
const route = endpoint({
  POST: async (req, ctx) => {
    const data = await move(
      parseId((await ctx.params).id),
      await input(req, transition),
    );
    return Response.json({ data });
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
