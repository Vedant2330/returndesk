"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { listUrl } from "@/client/listUrl";
import { useResource } from "@/client/useResource";
import { reasonLabels, resolutionLabels } from "@/domain/policy";
import type { DetailData } from "@/domain/types";
import { Stamp, Badge, Loading, Failure } from "./Common";
export default function Detail({ id }: { id: string }) {
  const back = listUrl(useSearchParams());
  const { value, error, refresh, busy } = useResource<{ data: DetailData }>(
    "/" + encodeURIComponent(id),
  );
  const r = value?.data;
  return (
    <div className="grid gap-5">
      <Link className="link w-fit" href={back}>
        ← Back to requests
      </Link>
      {error && <Failure error={error} retry={refresh} />}
      {busy && !r && <Loading />}
      {r && !error && (
        <>
          <div className="flex gap-3 items-center">
            <h1>{r.reference}</h1>
            <Badge status={r.status} />
          </div>
          <section className="panel p-5">
            <h2>
              {r.customerName} · {r.orderNumber}
            </h2>
            <p>{r.customerEmail}</p>
            <p className="my-4">
              {r.itemName} × {r.quantity} · {r.sku} · {reasonLabels[r.reason]}
            </p>
            {r.resolution && (
              <p>
                {resolutionLabels[r.resolution]}{" "}
                {r.refundAmount && "₹" + r.refundAmount}
              </p>
            )}
            Created <Stamp iso={r.createdAt} /> · Updated{" "}
            <Stamp iso={r.updatedAt} />
          </section>
          <section className="panel p-5">
            <h2>Notes ({r.notes.length})</h2>
            {r.notes.map((n) => (
              <div key={n.id} className="mt-3 whitespace-pre-wrap">
                {n.body}
                <br />
                <Stamp iso={n.createdAt} />
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
