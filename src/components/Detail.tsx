"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { listUrl } from "@/client/listUrl";
import { useResource } from "@/client/useResource";
import { policy, reasonLabels, statusLabels } from "@/domain/policy";
import type { DetailData, ReturnRequest } from "@/domain/types";
import { Stamp, Badge, Loading, Failure } from "./Common";
import Decisions, { decisionText } from "./Decisions";
import RequestForm from "./RequestForm";
import Notes from "./Notes";
import { Notice } from "./Notice";

function Facts({ r }: { r: DetailData }) {
  return (
    <section className="panel p-4 md:p-6">
      <h2>{r.customerName}</h2>
      <p className="text-muted mt-1">{r.customerEmail}</p>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line mt-5 pt-5">
        <div>
          <dt>Order number</dt>
          <dd>{r.orderNumber}</dd>
        </div>
        <div>
          <dt>SKU</dt>
          <dd>{r.sku}</dd>
        </div>
        <div>
          <dt>Item × units</dt>
          <dd>
            {r.itemName} × {r.quantity}
          </dd>
        </div>
        <div>
          <dt>Reason</dt>
          <dd>{reasonLabels[r.reason]}</dd>
        </div>
      </dl>
      {!policy[r.status].edit && (
        <div className="bg-slate-50 rounded-lg p-3 mt-5">
          {r.resolution && (
            <p className="font-semibold mb-1">Resolution · {decisionText(r)}</p>
          )}
          <p className="text-muted">Details locked after decision.</p>
        </div>
      )}
    </section>
  );
}
export default function Detail({ id }: { id: string }) {
  const back = listUrl(useSearchParams());
  const { value, error, refresh, busy, accept } = useResource<{
    data: DetailData;
  }>("/" + encodeURIComponent(id));
  const [editing, setEditing] = useState<ReturnRequest>();
  const [message, setMessage] = useState("");
  const r = value?.data;
  const stale = editing && editing.version !== r?.version;
  function focusTarget(edit = false) {
    requestAnimationFrame(() =>
      (
        document.getElementById(edit ? "edit-button" : "detail-title") ??
        document.querySelector("h1")
      )?.focus(),
    );
  }
  function saved(row: ReturnRequest) {
    if (!r) return;
    accept({ data: { ...row, notes: r.notes } });
    setMessage(
      editing
        ? "Changes saved."
        : "Request updated to " + statusLabels[row.status] + ".",
    );
    focusTarget(!!editing);
    setEditing(undefined);
    void refresh();
  }
  return (
    <div className="grid gap-5">
      <Link className="link w-fit" href={back}>
        ← Back to requests
      </Link>
      {!message && !editing && <Notice />}
      {message && (
        <p role="status" className="success">
          {message}
          {error && " Couldn’t refresh."}
        </p>
      )}
      {error && <Failure error={error} retry={refresh} />}
      {busy && !r && <Loading />}
      {r && error?.problem.code !== "NOT_FOUND" && (
        <>
          <div>
            <div className="flex gap-3 items-center">
              <h1 tabIndex={-1} id="detail-title">
                {r.reference}
              </h1>
              <Badge status={r.status} />
            </div>
            <div className="flex gap-x-5 gap-y-1 flex-wrap text-muted mt-2 text-[13px]">
              <span>
                Created <Stamp iso={r.createdAt} />
              </span>
              <span>
                Updated <Stamp iso={r.updatedAt} />
              </span>
            </div>
          </div>
          <div className="workspace">
            {(!editing || stale) && <Facts r={r} />}
            {editing ? (
              <RequestForm
                initial={editing}
                disabled={busy || !!error}
                back={back}
                stale={!!stale}
                saved={saved}
                reload={refresh}
                cancel={() => {
                  setEditing(undefined);
                  focusTarget(true);
                }}
              />
            ) : (
              <Decisions
                r={r}
                disabled={busy || !!error}
                back={back}
                reload={refresh}
                saved={saved}
                edit={() => {
                  setMessage("");
                  setEditing(r);
                  requestAnimationFrame(() =>
                    document.getElementById("customerName")?.focus(),
                  );
                }}
              />
            )}
            <Notes
              r={r}
              disabled={busy || !!error}
              reload={refresh}
              saved={(n) => {
                accept({ data: { ...r, notes: [...r.notes, n] } });
                setMessage("Note saved.");
                void refresh();
              }}
            />
          </div>
        </>
      )}
    </div>
  );
}
