import { statusLabels, type Status } from "@/domain/policy";
import type { ApiError } from "@/client/api";
const colors = {
  open: "bg-[#EDF2F7] text-[#334155]",
  in_review: "bg-[#FFF1D2] text-[#854A0E]",
  approved: "bg-[#EAF2FF] text-[#1849A9]",
  rejected: "bg-[#FDECEC] text-danger",
  completed: "bg-[#E2F5ED] text-[#116348]",
};
export function Badge({ status }: { status: Status }) {
  return (
    <span
      className={
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap " +
        colors[status]
      }
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {statusLabels[status]}
    </span>
  );
}
const format = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Kolkata",
});
export function Stamp({
  iso,
  short = false,
}: {
  iso: string;
  short?: boolean;
}) {
  const text = format.format(new Date(iso));
  return (
    <time
      dateTime={iso}
      title={text + " IST"}
      className="text-muted tabular-nums"
    >
      {short ? text.replace(/ \d{4},?/, " ·") : text + " IST"}
    </time>
  );
}
export function Loading() {
  return (
    <div role="status" className="panel p-5 text-muted">
      Loading…
      {[1, 2, 3].map((n) => (
        <div key={n} className="mt-4 h-12 rounded-lg bg-slate-50" />
      ))}
    </div>
  );
}
export function Failure({
  error,
  retry,
}: {
  error: ApiError;
  retry: () => void;
}) {
  return (
    <div role="alert" className="alert">
      {error.message}
      {error.problem.code !== "NOT_FOUND" && (
        <button className="ml-3" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  );
}
