import { criteria, endpoint, input } from "@/server/http";
import { list } from "@/server/queries";
import { create } from "@/server/requests";
import { intake } from "@/domain/schemas";
const route = endpoint(
  {
    GET: async (req) => Response.json(await list(criteria(req))),
    POST: async (req) => {
      const data = await create(await input(req, intake));
      return Response.json(
        { data },
        { status: 201, headers: { Location: "/api/requests/" + data.id } },
      );
    },
  },
  true,
);
export {
  route as GET,
  route as HEAD,
  route as POST,
  route as PUT,
  route as PATCH,
  route as DELETE,
  route as OPTIONS,
};
