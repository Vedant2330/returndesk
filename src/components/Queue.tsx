"use client";
import { Notice } from "./Notice";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { useResource } from "@/client/useResource";
import { reasonLabels, statusLabels } from "@/domain/policy";
import type { Results } from "@/domain/types";
import { Badge, Stamp, Loading, Failure } from "./Common";
const sorts = {
  "createdAt-desc": "Newest first",
  "createdAt-asc": "Oldest first",
  "customerName-asc": "Customer A–Z",
  "customerName-desc": "Customer Z–A",
  "reference-asc": "Reference ↑",
  "reference-desc": "Reference ↓",
};
function options(labels: Record<string, string>) {
  return Object.entries(labels).map(([key, label]) => (
    <option value={key} key={key}>
      {label}
    </option>
  ));
}
function url(query: string, patch: Record<string, string>) {
  const next = new URLSearchParams(query);
  for (const [key, value] of Object.entries({ page: "1", ...patch })) {
    if (!value || (key === "page" && value === "1")) next.delete(key);
    else next.set(key, value);
  }
  return next.size ? "/?" + next : "/";
}
export default function Queue() {
  const params = useSearchParams(),
    router = useRouter();
  const search = useRef<HTMLInputElement>(null);
  const query = params.toString();
  const suffix = query ? "?" + query : "";
  const { value, busy, error, refresh } = useResource<Results>(suffix);
  const change = (patch: Record<string, string>) =>
    url(query, patch) === "/" + suffix
      ? refresh()
      : router.push(url(query, patch), { scroll: !!patch.page });
  const meta = value?.meta;
  useEffect(() => {
    if (meta && meta.total && meta.page > meta.totalPages)
      router.replace(url(query, { page: String(meta.totalPages) }));
  }, [meta, query, router]);
  const filtered = !!(
    params.get("q") ||
    params.get("status") ||
    params.get("reason")
  );
  return (
    <div className="grid gap-5">
      <Notice />
      <div className="flex items-center gap-2 md:gap-3 flex-wrap">
        <h1>Requests</h1>
        <span className="text-muted tabular-nums" aria-live="polite">
          {meta ? meta.total + " total" : ""}
        </span>
        <Link
          className="button primary ml-auto"
          href={"/requests/new" + suffix}
        >
          <span aria-hidden className="text-lg font-normal">
            +
          </span>{" "}
          New request
        </Link>
      </div>
      <div className="toolbar">
        <form
          className="flex gap-2 min-w-0"
          onSubmit={(e) => {
            e.preventDefault();
            change({
              q: String(new FormData(e.currentTarget).get("q")).trim(),
            });
          }}
        >
          <div className="relative grow min-w-0">
            <svg
              aria-hidden
              className="absolute top-1/2 -translate-y-1/2 left-3 text-muted"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="10" cy="10" r="7" />
              <path d="m15 15 6 6" />
            </svg>
            <input
              ref={search}
              type="search"
              className="max-md:placeholder:text-[13px]"
              name="q"
              key={params.get("q") || ""}
              defaultValue={params.get("q") || ""}
              style={{ paddingLeft: 38 }}
              aria-label="Search customer, order or reference"
              placeholder="Customer, order or reference"
            />
          </div>
          <button className="primary shrink-0 whitespace-nowrap">Search</button>
        </form>
        <select
          aria-label="Status"
          value={params.get("status") || ""}
          onChange={(e) => change({ status: e.target.value })}
        >
          <option value="">All statuses</option>
          {options(statusLabels)}
        </select>
        <select
          aria-label="Reason"
          value={params.get("reason") || ""}
          onChange={(e) => change({ reason: e.target.value })}
        >
          <option value="">All reasons</option>
          {options(reasonLabels)}
        </select>
        <select
          aria-label="Sort requests"
          value={
            (params.get("sort") || "createdAt") +
            "-" +
            (params.get("dir") || "desc")
          }
          onChange={(e) => {
            const [sort, dir] = e.target.value.split("-");
            change({ sort, dir });
          }}
        >
          {options(sorts)}
        </select>
      </div>
      {(filtered || error) && (
        <div className="flex items-center gap-3 text-muted flex-wrap">
          {[
            params.get("q"),
            Object.entries(statusLabels).find(
              ([k]) => k === params.get("status"),
            )?.[1],
            Object.entries(reasonLabels).find(
              ([k]) => k === params.get("reason"),
            )?.[1],
          ]
            .filter(Boolean)
            .join(" · ")}
          <Link
            href="/"
            className="link"
            onNavigate={() => {
              if (search.current) search.current.value = "";
            }}
          >
            Clear filters
          </Link>
        </div>
      )}
      {error && <Failure error={error} retry={refresh} />}
      <div aria-busy={busy}>
        {!value ? (
          busy && <Loading />
        ) : !value.data.length ? (
          <section className="panel py-16 text-center">
            <h2>
              {filtered
                ? "No requests match these filters."
                : meta?.total
                  ? "Loading…"
                  : "No return requests yet."}
            </h2>
          </section>
        ) : (
          <div className="panel overflow-hidden">
            <table className="hidden md:table table-fixed w-full text-left">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th className="max-lg:hidden">Customer</th>
                  <th className="w-[24%]">Item × units</th>
                  <th className="max-lg:hidden">Reason</th>
                  <th>Status</th>
                  <th>Created · IST</th>
                </tr>
              </thead>
              <tbody>
                {value.data.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link
                        className="reference"
                        href={"/requests/" + r.id + suffix}
                      >
                        {r.reference}
                      </Link>
                      <span className="block text-muted text-xs">
                        {r.orderNumber}
                      </span>
                      <span className="lg:hidden">{r.customerName}</span>
                    </td>
                    <td className="max-lg:hidden">{r.customerName}</td>
                    <td>
                      {r.itemName}{" "}
                      <span className="text-muted whitespace-nowrap">
                        × {r.quantity}
                      </span>
                      <span className="block text-muted lg:hidden">
                        {reasonLabels[r.reason]}
                      </span>
                    </td>
                    <td className="max-lg:hidden">{reasonLabels[r.reason]}</td>
                    <td>
                      <Badge status={r.status} />
                    </td>
                    <td className="text-[13px]">
                      <Stamp iso={r.createdAt} short />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="md:hidden">
              {value.data.map((r) => (
                <Link
                  key={r.id}
                  href={"/requests/" + r.id + suffix}
                  className="block p-4 border-b border-line hover:bg-slate-50"
                >
                  <div className="flex justify-between items-center gap-2 mb-1">
                    <strong className="text-brand">{r.reference}</strong>
                    <Badge status={r.status} />
                  </div>
                  <p className="font-medium">
                    {r.customerName} · {r.orderNumber}
                  </p>
                  {r.itemName} × {r.quantity}
                  <div className="flex justify-between gap-2 text-muted text-xs mt-2">
                    {reasonLabels[r.reason]}
                    <Stamp short iso={r.createdAt} />
                  </div>
                </Link>
              ))}
            </div>
            <nav
              aria-label="Request pages"
              className="flex flex-wrap items-center justify-between gap-3 p-4 text-muted tabular-nums"
            >
              <label className="flex items-center gap-2">
                Rows
                <select
                  className="w-auto!"
                  value={value.meta.pageSize}
                  onChange={(e) => change({ pageSize: e.target.value })}
                >
                  {[10, 20, 50].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <div className="flex items-center gap-3">
                <button
                  disabled={value.meta.page <= 1 || busy}
                  onClick={() => change({ page: String(value.meta.page - 1) })}
                >
                  Previous
                </button>
                {value.meta.page} of {value.meta.totalPages}
                <button
                  disabled={value.meta.page >= value.meta.totalPages || busy}
                  onClick={() => change({ page: String(value.meta.page + 1) })}
                >
                  Next
                </button>
              </div>
            </nav>
          </div>
        )}
      </div>
    </div>
  );
}
