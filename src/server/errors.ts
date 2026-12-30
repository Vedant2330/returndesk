import type { Problem } from "@/domain/types";
export class Refusal extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Problem["fields"],
  ) {
    super(message);
  }
}
export function classify(error: unknown) {
  if (error instanceof Refusal) return error;
  const db = error as { code?: string; constraint?: string; message?: string };
  if (db?.code === "23505" && db.constraint === "requests_one_live_item")
    return new Refusal(
      409,
      "DUPLICATE_LIVE_ITEM",
      "An unresolved return already exists for this order and SKU. A removed Open request still blocks this item.",
    );
  if (
    /^(08|53|57P|40|55P03|57014|28|DB_CONFIG|E(CONN|HOST|NET|PIPE|AI_|NOTFOUND|TIMEDOUT))/.test(
      db?.code ?? "",
    ) ||
    /connection terminated|timeout exceeded/i.test(db?.message ?? "")
  )
    return new Refusal(
      503,
      "DB_UNAVAILABLE",
      "Database unavailable. Reload before trying again.",
    );
  return new Refusal(
    500,
    "INTERNAL_ERROR",
    "Something went wrong. Reload before trying again.",
  );
}
