import { criteria, endpoint } from "@/server/http";
import { list } from "@/server/queries";
const route = endpoint(
  { GET: async (req) => Response.json(await list(criteria(req))) },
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
