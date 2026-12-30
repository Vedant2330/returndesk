"use client";

import { useEffect, useRef, useState } from "react";
import { scanInvoice } from "@/client/invoiceOcr";
import {
  approvedValues,
  invoiceKeys,
  parseInvoice,
  type Choices,
  type Dirty,
  type Suggestions,
} from "@/domain/invoice";
import { intake, draftQuantity } from "@/domain/schemas";

type Props = {
  draft: Suggestions;
  dirty: Dirty;
  apply: (patch: Partial<Suggestions>) => void;
  disabled: boolean;
};
type Review = ReturnType<typeof parseInvoice> & { uncertain: boolean };
type Scan =
  | { state: "closed" | "ready" | "loading" | "reading" }
  | { state: "failed"; message: string }
  | { state: "review"; result: Review };

function ReviewFields({
  result,
  draft,
  dirty,
  disabled,
  apply,
}: Props & { result: Review }) {
  const { shared, items, uncertain } = result;
  const [selected, select] = useState(items.length > 1 ? -1 : 0);
  const [values, setValues] = useState<Suggestions>(() => ({
    ...shared,
    ...(items[selected] ?? { itemName: "", sku: "", quantity: "" }),
  }));
  const [choices, setChoices] = useState<Choices>({});
  const patch = approvedValues(draft, dirty, values, choices, uncertain);
  const errors = new Map<string, string>();
  for (const key of invoiceKeys) {
    const value =
      key === "quantity" ? draftQuantity(values.quantity) : values[key];
    const parsed = intake.shape[key].safeParse(value);
    if (!parsed.success) {
      errors.set(
        key,
        values[key].trim()
          ? parsed.error.issues[0].message
          : "Missing or unclear. Enter a value or skip it.",
      );
      delete patch[key];
    }
  }
  return (
    <div className="grid gap-3 min-w-0">
      {uncertain && (
        <p className="alert">
          Low confidence. Check the image and select each value you trust.
        </p>
      )}
      {items.length === 0 && (
        <p className="alert">
          Couldn’t identify a single item. Enter the item details manually.
        </p>
      )}
      {items.length > 1 && (
        <div>
          <label className="label" htmlFor="scan-item">
            Choose one item to return
          </label>
          <select
            id="scan-item"
            value={selected}
            onChange={(e) => {
              const index = Number(e.target.value);
              select(index);
              setValues({ ...values, ...items[index] });
              const { customerName, customerEmail, orderNumber } = choices;
              setChoices({ customerName, customerEmail, orderNumber });
            }}
          >
            <option disabled value={-1}>
              Select an item
            </option>
            {items.map((item, i) => (
              <option value={i} key={i}>
                {item.itemName || "Unknown item"} · {item.sku || "Missing SKU"}{" "}
                · × {item.quantity || "?"}
              </option>
            ))}
          </select>
        </div>
      )}
      {invoiceKeys.map((key) => {
        const label = intake.shape[key].description;
        const id = "scan-" + key;
        const conflict = dirty[key] && draft[key] !== values[key];
        const waiting = selected < 0 && !(key in shared);
        const error = !waiting && errors.get(key);
        return (
          <div key={key}>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label htmlFor={id} className="text-[13px] font-semibold">
                {label}
              </label>
              <label className="flex items-center gap-2 text-[13px] min-h-6 cursor-pointer text-brand">
                <input
                  type="checkbox"
                  aria-label={"Use " + label}
                  checked={key in patch}
                  disabled={!!error || waiting}
                  onChange={(e) =>
                    setChoices({
                      ...choices,
                      [key]: e.target.checked
                        ? { current: draft[key], suggestion: values[key] }
                        : false,
                    })
                  }
                />
                {conflict ? "Replace mine" : "Use"}
              </label>
            </div>
            <input
              id={id}
              value={values[key]}
              autoComplete="off"
              spellCheck={false}
              disabled={waiting}
              placeholder={waiting ? "Choose an item first" : undefined}
              inputMode={key === "quantity" ? "numeric" : undefined}
              aria-invalid={!!error}
              aria-describedby={error || conflict ? id + "-info" : undefined}
              onChange={(e) => setValues({ ...values, [key]: e.target.value })}
            />
            <div id={id + "-info"}>
              {error && <p className="error">{error}</p>}
              {conflict && !waiting && (
                <p className="text-[13px] text-muted mt-1">
                  {key in patch ? "Replacing" : "Keep mine"} ·{" "}
                  {draft[key] || "Blank"}
                </p>
              )}
            </div>
          </div>
        );
      })}
      <button
        type="button"
        className="primary mt-1"
        disabled={disabled || selected < 0 || !Object.keys(patch).length}
        onClick={() => apply(patch)}
      >
        Apply to form
      </button>
    </div>
  );
}

function Preview({ url }: { url: string }) {
  const modal = useRef<HTMLDialogElement>(null);
  // Blob previews have no remote source to optimize. Next Image can log the
  // private object URL in development when dimensions differ from its props.
  return (
    <div className="min-w-0 md:sticky md:top-4">
      <button
        className="preview"
        type="button"
        onClick={() => modal.current?.showModal()}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt="Invoice preview"
          className="w-full h-auto max-h-[55vh] object-contain"
        />
        <span>Enlarge invoice</span>
      </button>
      <dialog
        ref={modal}
        aria-label="Invoice preview"
        className="invoice-dialog"
      >
        <button
          className="sticky top-0"
          type="button"
          onClick={() => modal.current?.close()}
        >
          Close preview
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="Invoice" className="max-w-none mt-2 h-auto" />
      </dialog>
    </div>
  );
}

export default function InvoiceScanner(props: Props) {
  const [scan, setScan] = useState<Scan>({ state: "closed" });
  const [preview, setPreview] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const dispose = useRef<() => void>(undefined);
  const source = useRef<File | "sample">(undefined);
  useEffect(() => () => dispose.current?.(), []);
  function close() {
    dispose.current?.();
    dispose.current = undefined;
    source.current = undefined;
    setPreview("");
    setScan({ state: "closed" });
    requestAnimationFrame(() => trigger.current?.focus());
  }
  function start(image: File | "sample") {
    dispose.current?.();
    source.current = image;
    setPreview("");
    setScan({ state: "loading" });
    dispose.current = scanInvoice(image, {
      preview: setPreview,
      reading: () => setScan({ state: "reading" }),
      complete: ({ text, confidence }) =>
        setScan({
          state: "review",
          result: { ...parseInvoice(text), uncertain: !(confidence >= 80) },
        }),
      failed: (message) => {
        setPreview("");
        setScan({ state: "failed", message });
      },
    });
  }
  if (scan.state === "closed")
    return (
      <button
        type="button"
        ref={trigger}
        disabled={props.disabled}
        className="w-fit text-brand!"
        onClick={() => setScan({ state: "ready" })}
      >
        <svg
          aria-hidden
          width="18"
          height="18"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="1.8"
          fill="none"
          strokeLinecap="round"
        >
          <path d="M3 8V4h5m8 0h5v4m0 8v4h-5m-8 0H3v-4M3 12h18M9 8h6m-6 8h4" />
        </svg>
        Scan invoice
      </button>
    );
  return (
    <section className="panel grid gap-4 p-4 md:p-6" aria-label="Scan invoice">
      <div>
        <h2>Scan invoice</h2>
        <p className="font-medium mt-1">
          Use fictional invoices only. Anyone can view saved requests.
        </p>
        <p className="text-muted mt-1">
          Processed in this browser · One PNG or JPEG · Up to 5 MiB and 12
          megapixels
        </p>
      </div>
      <div className="grid sm:flex sm:flex-wrap gap-2">
        <button autoFocus type="button" onClick={() => start("sample")}>
          Try sample invoice
        </button>
        <button type="button" onClick={() => input.current?.click()}>
          Choose image
        </button>
        <input
          hidden
          type="file"
          ref={input}
          accept="image/png,image/jpeg"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) start(file);
          }}
        />
        {scan.state === "failed" && (
          <button
            type="button"
            onClick={() => source.current && start(source.current)}
          >
            Retry
          </button>
        )}
        <button type="button" className="sm:ml-auto" onClick={close}>
          Cancel
        </button>
      </div>
      {scan.state === "failed" && (
        <p className="alert" role="alert">
          {scan.message}
        </p>
      )}
      <div role="status" className="empty:hidden text-brand font-medium">
        {scan.state === "loading" && "Loading invoice scanner…"}
        {scan.state === "reading" && "Reading invoice…"}
        {scan.state === "review" &&
          "Review the suggestions against the invoice. Only checked values will be applied."}
      </div>
      {preview && (
        <div className="grid md:grid-cols-2 gap-5 items-start border-t border-line pt-4">
          <Preview url={preview} />
          {scan.state === "review" && (
            <ReviewFields
              {...props}
              result={scan.result}
              apply={(patch) => {
                close();
                props.apply(patch);
              }}
            />
          )}
        </div>
      )}
    </section>
  );
}
