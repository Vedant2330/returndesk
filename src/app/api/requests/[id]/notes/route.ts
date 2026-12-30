import { parseId, endpoint, input } from "@/server/http";
import { append } from "@/server/requests";
import { note } from "@/domain/schemas";
const route = endpoint({
  POST: async (req, ctx) => {
    const data = await append(
      parseId((await ctx.params).id),
      (await input(req, note)).body,
    );
    return Response.json({ data }, { status: 201 });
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
