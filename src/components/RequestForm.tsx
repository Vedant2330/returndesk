"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  intake,
  draftQuantity,
  fieldErrors,
  type Intake,
} from "@/domain/schemas";
import { reasonLabels } from "@/domain/policy";
import type { Problem, ReturnRequest } from "@/domain/types";
import { api, ApiError } from "@/client/api";
import { announceNext } from "./Notice";

import InvoiceScanner from "./InvoiceScanner";
import type { Dirty } from "@/domain/invoice";

const keys = Object.keys(intake.shape) as (keyof Intake)[];
function fields(row?: ReturnRequest) {
  return Object.fromEntries(
    keys.map((k) => [k, String(row?.[k] ?? (k === "quantity" ? 1 : ""))]),
  ) as Record<keyof Intake, string>;
}

type Props = {
  back: string;
  allowScan?: boolean;
  initial?: ReturnRequest;
  stale?: boolean;
  disabled?: boolean;
  cancel?: () => void;
  saved?: (r: ReturnRequest) => void;
  reload?: () => void;
};
export default function RequestForm({
  allowScan,
  initial,
  back,
  stale,
  disabled,
  cancel,
  saved,
  reload,
}: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState(() => fields(initial));
  const [dirty, setDirty] = useState<Dirty>({});
  const [problem, setProblem] = useState<Problem>();
  const [pending, setPending] = useState(false);
  const original = fields(initial);
  const changed = keys.filter((k) => draft[k] !== original[k]);
  const duplicate = problem?.code === "DUPLICATE_LIVE_ITEM";
  const uncertain = problem?.code === "NETWORK";
  function fail(error: Problem) {
    setProblem(error);
    requestAnimationFrame(() =>
      document
        .getElementById(
          error.code === "DUPLICATE_LIVE_ITEM"
            ? "orderNumber"
            : (keys.find((k) => error.fields?.[k]) ?? "form-alert"),
        )
        ?.focus(),
    );
  }
  function update(patch: Partial<typeof draft>) {
    setDraft({ ...draft, ...patch });
    if (allowScan)
      setDirty({
        ...dirty,
        ...Object.fromEntries(Object.keys(patch).map((k) => [k, true])),
      });
    if (!problem?.fields) return setProblem(undefined);
    const fields = { ...problem.fields };
    for (const key of Object.keys(patch)) delete fields[key];
    setProblem(Object.keys(fields).length ? { ...problem, fields } : undefined);
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending || stale || disabled) return;
    const parsed = intake.safeParse({
      ...draft,
      quantity: draftQuantity(draft.quantity),
    });
    if (!parsed.success)
      return fail({
        code: "VALIDATION_ERROR",
        message: "Check the highlighted fields.",
        fields: fieldErrors(parsed.error),
      });
    setPending(true);
    setProblem(undefined);
    try {
      const values = parsed.data;
      const body = initial
        ? {
            ...Object.fromEntries(changed.map((k) => [k, values[k]])),
            expectedVersion: initial.version,
          }
        : values;
      const { data } = await api<{ data: ReturnRequest }>(
        initial ? "/" + initial.id : "",
        initial ? "PATCH" : "POST",
        body,
      );
      if (saved) saved(data);
      else {
        announceNext(data.reference + " created.");
        router.replace("/requests/" + data.id + back.slice(1));
      }
    } catch (e) {
      const error = (e as ApiError).problem;
      setPending(false);
      fail(error);
      if (error.code !== "VALIDATION_ERROR") reload?.();
    }
  }
  return (
    <>
      {allowScan && !initial && (
        <InvoiceScanner
          draft={draft}
          dirty={dirty}
          disabled={pending}
          apply={(patch) => {
            update(patch);
            const next = { ...draft, ...patch };
            const focus = keys.find((k) => !next[k].trim()) ?? "reason";
            requestAnimationFrame(() =>
              document.getElementById(focus)?.focus(),
            );
          }}
        />
      )}
      <form
        className="panel p-4 md:p-6 grid gap-5"
        noValidate
        onSubmit={submit}
      >
        <h2>
          {initial
            ? stale
              ? "Your previous draft"
              : "Edit details"
            : "Request details"}
        </h2>
        {stale && (
          <div className="alert" role="alert">
            This request changed while you were working. Compare your draft with
            the latest details above. Close the draft to start again.
          </div>
        )}
        {problem && !stale && (
          <div className="alert" role="alert" tabIndex={-1} id="form-alert">
            {problem.message}{" "}
            {(duplicate || uncertain) && (
              <Link
                className="link underline"
                target="_blank"
                href={"/?q=" + encodeURIComponent(draft.orderNumber.trim())}
              >
                Search this order in a new tab
              </Link>
            )}
          </div>
        )}
        <fieldset
          disabled={pending || stale}
          className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0"
        >
          {keys.map((k) => {
            const error = problem?.fields?.[k]?.[0];
            const props = {
              id: k,
              name: k,
              value: draft[k],
              required: true,
              "aria-invalid": !!error,
              "aria-describedby": error ? k + "-error" : undefined,
              onChange: (
                e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
              ) => {
                update({ [k]: e.target.value });
              },
            };
            return (
              <div key={k} className={k === "reason" ? "md:col-span-2" : ""}>
                <label className="label" htmlFor={k}>
                  {intake.shape[k].description}
                </label>
                {k === "reason" ? (
                  <select {...props}>
                    <option value="">Choose a reason</option>
                    {Object.entries(reasonLabels).map(([v, text]) => (
                      <option key={v} value={v}>
                        {text}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    {...props}
                    type={k === "customerEmail" ? "email" : "text"}
                    autoFocus={!!initial && k === "customerName"}
                    autoComplete="off"
                    inputMode={k === "quantity" ? "numeric" : undefined}
                  />
                )}
                {error && (
                  <p id={k + "-error"} className="error">
                    {error}
                  </p>
                )}
              </div>
            );
          })}
        </fieldset>
        <div className="flex gap-3 flex-wrap">
          {!stale && (
            <button
              className="primary"
              disabled={pending || disabled || (!!initial && !changed.length)}
            >
              {pending
                ? "Saving…"
                : initial
                  ? "Save changes"
                  : "Create request"}
            </button>
          )}
          {initial ? (
            <button type="button" disabled={pending} onClick={cancel}>
              {stale ? "Close draft" : "Cancel"}
            </button>
          ) : (
            !pending && (
              <Link className="button" href={back}>
                Cancel
              </Link>
            )
          )}
        </div>
      </form>
    </>
  );
}
