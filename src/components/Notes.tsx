import { useState } from "react";
import { api, ApiError } from "@/client/api";
import { note } from "@/domain/schemas";
import type { DetailData, Note } from "@/domain/types";
import { Stamp } from "./Common";
export default function Notes({
  r,
  saved,
  reload,
  disabled,
}: {
  r: DetailData;
  saved: (n: Note) => void;
  reload: () => void;
  disabled: boolean;
}) {
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending || disabled || uncertain) return;
    const parsed = note.safeParse({ body });
    if (!parsed.success) {
      setError("Enter a note of 1 to 2,000 characters.");
      document.getElementById("body")?.focus();
      return;
    }
    setPending(true);
    setError("");
    try {
      const { data } = await api<{ data: Note }>(
        "/" + r.id + "/notes",
        "POST",
        parsed.data,
      );
      setBody("");
      saved(data);
      requestAnimationFrame(() => document.getElementById("body")?.focus());
    } catch (e) {
      setError((e as ApiError).message);
      setUncertain((e as ApiError).problem.code !== "VALIDATION_ERROR");
      reload();
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="panel p-4 md:p-6">
      <div className="flex justify-between items-center mb-4">
        <h2>Notes ({r.notes.length})</h2>
        <span className="text-muted text-xs">Oldest first</span>
      </div>
      {!r.notes.length && <p className="text-muted">No notes yet.</p>}
      <ol>
        {r.notes.map((n) => (
          <li key={n.id} className="note">
            <p className="text-xs mb-1">
              <Stamp iso={n.createdAt} />
            </p>
            <p className="whitespace-pre-wrap">{n.body}</p>
          </li>
        ))}
      </ol>
      <form onSubmit={submit} className="mt-5">
        <label className="label" htmlFor="body">
          Add note
        </label>
        <textarea
          rows={3}
          id="body"
          aria-describedby="note-info note-error"
          value={body}
          disabled={pending}
          onChange={(e) => {
            setBody(e.target.value);
            if (!uncertain) setError("");
          }}
        />
        <p id="note-error" role="alert" className="error">
          {error}
        </p>
        {uncertain && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setUncertain(false);
              setError("");
            }}
          >
            I checked the latest notes
          </button>
        )}
        <div className="flex justify-between items-center mt-2 flex-wrap gap-3">
          <span id="note-info" className="text-xs text-muted">
            Notes are permanent · {Array.from(body).length}/2,000
          </span>
          <button
            className="primary"
            disabled={disabled || pending || uncertain}
          >
            {pending ? "Saving…" : "Save note"}
          </button>
        </div>
      </form>
    </section>
  );
}
