import { endpoint } from "@/server/http";
const route = endpoint({});
export {
  route as GET,
  route as HEAD,
  route as POST,
  route as PUT,
  route as PATCH,
  route as DELETE,
  route as OPTIONS,
};
