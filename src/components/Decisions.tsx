import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  policy,
  resolutionLabels,
  resolutions,
  type Status,
} from "@/domain/policy";
import { amount } from "@/domain/schemas";
import { toPaise, fromPaise } from "@/domain/money";
import type { ReturnRequest } from "@/domain/types";
import { api, ApiError } from "@/client/api";
import { announceNext } from "./Notice";

export function decisionText(r: ReturnRequest) {
  if (!r.resolution) return "";
  return (
    resolutionLabels[r.resolution] +
    (r.refundAmount ? " · ₹" + r.refundAmount : "")
  );
}
const actions = {
  approved: "Approve",
  rejected: "Reject",
  completed: "Complete",
  in_review: "Start review",
  remove: "Remove",
};
type Action = keyof typeof actions;
type Props = {
  r: ReturnRequest;
  back: string;
  edit: () => void;
  saved: (r: ReturnRequest) => void;
  reload: () => void;
  disabled: boolean;
};
export default function Decisions({
  r,
  back,
  edit,
  saved,
  reload,
  disabled,
}: Props) {
  const router = useRouter();
  const [task, setTask] = useState<{ action: Action; version: number }>();
  const [resolution, choose] = useState<ReturnRequest["resolution"]>(null);
  const [refund, setRefund] = useState("");
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState("");
  const [pending, setPending] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const action = task?.action;
  const stale = task && task.version !== r.version;
  const unavailable = disabled || pending || !!stale;
  const { targets, remove, edit: canEdit } = policy[r.status];
  const paise = toPaise(refund);
  const isModal =
    action === "completed" || action === "rejected" || action === "remove";
  useEffect(() => {
    if (isModal) modal.current?.showModal();
    if (action === "approved") document.getElementById("refund")?.focus();
  }, [action, isModal]);
  function cancel() {
    modal.current?.close();
    setTask(undefined);
    setError("");
    choose(null);
    setInvalid("");
    setRefund("");
    requestAnimationFrame(() =>
      (
        document.getElementById(String(action) + "-button") ??
        document.querySelector("h1")
      )?.focus(),
    );
  }
  async function send(target: Action) {
    if (unavailable) return;
    if (target === "approved") {
      if (!resolution) {
        setInvalid("Choose a resolution.");
        document.getElementById("refund")?.focus();
        return;
      }
      if (resolution === "refund") {
        const result = amount.safeParse(refund);
        if (!result.success) {
          setInvalid(result.error.issues[0].message);
          document.getElementById("amount")?.focus();
          return;
        }
      }
    }
    setPending(true);
    setError("");
    try {
      if (target === "remove") {
        await api("/" + r.id, "DELETE");
        announceNext(r.reference + " removed from the desk.");
        router.replace(back);
        return;
      }
      const command = {
        to: target,
        expectedVersion: task?.version ?? r.version,
        ...(target === "approved"
          ? {
              resolution,
              ...(resolution === "refund" ? { refundAmount: refund } : {}),
            }
          : {}),
      };
      const { data } = await api<{ data: ReturnRequest }>(
        "/" + r.id + "/transitions",
        "POST",
        command,
      );
      modal.current?.close();
      setTask(undefined);
      choose(null);
      setRefund("");
      setPending(false);
      setInvalid("");
      saved(data);
    } catch (e) {
      setPending(false);
      setError((e as ApiError).message);
      reload();
    }
  }
  const feedback =
    error || stale ? (
      <div className="alert" role="alert">
        {stale
          ? "This request changed while you were working. Cancel and review the latest details."
          : error}
      </div>
    ) : null;
  if (action === "approved")
    return (
      <aside className="panel p-5">
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send("approved");
          }}
        >
          <h2>Approve request</h2>
          {feedback}
          <fieldset
            disabled={unavailable}
            aria-describedby={invalid ? "approval-error" : undefined}
          >
            <legend className="label">Resolution</legend>
            {resolutions.map((v) => (
              <label key={v} className="choice">
                <input
                  type="radio"
                  name="resolution"
                  id={v}
                  value={v}
                  checked={resolution === v}
                  onChange={() => {
                    choose(v);
                    setRefund("");
                    setInvalid("");
                    setError("");
                  }}
                />
                {resolutionLabels[v]}
              </label>
            ))}
            {resolution === "refund" && (
              <div className="mt-3">
                <label htmlFor="amount" className="label">
                  Refund amount (INR)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={refund}
                  id="amount"
                  placeholder="749.50"
                  aria-invalid={!!invalid}
                  aria-describedby={invalid ? "approval-error" : undefined}
                  onChange={(e) => {
                    setRefund(e.target.value);
                    setInvalid("");
                  }}
                />
              </div>
            )}
            {invalid && (
              <p role="alert" className="error" id="approval-error">
                {invalid}
              </p>
            )}
          </fieldset>
          {!stale && targets.includes("approved") && (
            <button className="primary" disabled={unavailable}>
              {pending
                ? "Approving…"
                : "Confirm approval" +
                  (resolution === "refund" && paise
                    ? " · ₹" + fromPaise(paise)
                    : "")}
            </button>
          )}
          <button type="button" onClick={cancel} disabled={pending}>
            Cancel
          </button>
        </form>
      </aside>
    );
  const confirm =
    action === "remove"
      ? "Remove request"
      : action === "rejected"
        ? "Reject request"
        : "Complete request";
  return (
    <aside className="panel p-5 grid gap-4">
      <h2>{targets.length ? "Next action" : "Request closed"}</h2>
      <p className="text-muted">
        {
          {
            open: "Check the details before starting a review.",
            in_review: "Review the item and notes before deciding.",
            approved: "Mark complete once fulfilment is confirmed.",
            completed: "Fulfilment is complete. You can still add notes.",
            rejected: "Rejection is final. You can still add notes.",
          }[r.status]
        }
      </p>
      {!isModal && feedback}
      <div className="grid gap-2">
        {targets.map((target: Status) => {
          if (target === "open") return null;
          return (
            <button
              key={target}
              id={target + "-button"}
              className={target === "rejected" ? "danger" : "primary"}
              disabled={disabled || pending}
              onClick={() => {
                setError("");
                if (target === "in_review") void send(target);
                else setTask({ action: target, version: r.version });
              }}
            >
              {pending && !task ? "Starting…" : actions[target]}
            </button>
          );
        })}
        {canEdit && (
          <button
            disabled={disabled || pending}
            onClick={edit}
            id="edit-button"
          >
            Edit
          </button>
        )}
        {remove && (
          <button
            className="danger subtle"
            disabled={disabled || pending}
            id="remove-button"
            onClick={() => {
              setError("");
              setTask({ action: "remove", version: r.version });
            }}
          >
            Remove
          </button>
        )}
      </div>
      {isModal && (
        <dialog
          ref={modal}
          aria-labelledby="confirm-title"
          aria-describedby="confirm-description"
          onCancel={(e) => {
            e.preventDefault();
            if (!pending) cancel();
          }}
        >
          <div className="grid gap-4">
            <h2 id="confirm-title">
              {actions[action]} {r.reference}
              {action === "remove" ? " from the desk" : ""}?
            </h2>
            <p id="confirm-description">
              {action === "remove"
                ? "The request and notes will be kept, but you won’t be able to open them again." +
                  (r.status === "open"
                    ? " This order and SKU will still be blocked. To allow another return, review and reject instead."
                    : "")
                : action === "rejected"
                  ? "Rejection is final. Details will be locked and notes will remain available."
                  : decisionText(r) + ". Confirm fulfilment is complete."}
            </p>
            {feedback}
            <div className="flex flex-col sm:flex-row gap-3 justify-end">
              <button type="button" disabled={pending} onClick={cancel}>
                Cancel
              </button>
              {!stale && (
                <button
                  className={action === "completed" ? "primary" : "destructive"}
                  disabled={unavailable}
                  onClick={() => send(action)}
                >
                  {pending ? "Saving…" : confirm}
                </button>
              )}
            </div>
          </div>
        </dialog>
      )}
    </aside>
  );
}
