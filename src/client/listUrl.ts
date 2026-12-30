import { listQuery } from "@/domain/schemas";
export function listUrl(params: URLSearchParams) {
  return params.size &&
    new Set(params.keys()).size === params.size &&
    listQuery.safeParse(Object.fromEntries(params)).success
    ? "/?" + params
    : "/";
}
