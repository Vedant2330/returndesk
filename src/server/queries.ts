import type { PoolClient } from "pg";
import type { Criteria } from "@/domain/schemas";
import { transaction } from "./db";
import { mapRequest, mapNote, type Row, type NoteRow } from "./map";
import { Refusal } from "./errors";

const source = ` FROM requests WHERE removed_at IS NULL
 AND ($2::text IS NULL OR status=$2)
 AND ($3::text IS NULL OR reason=$3)
 AND ($1::text='' OR strpos(lower(customer_name),lower($1))>0
 OR strpos(lower(customer_email),lower($1))>0
 OR strpos(lower(order_number),lower($1))>0
 OR strpos(lower(reference),lower($1))>0)`;

export function list({
  q,
  status,
  reason,
  sort,
  dir,
  page,
  pageSize,
}: Criteria) {
  const column = {
    createdAt: "created_at",
    reference: "id",
    customerName: "lower(customer_name)",
  }[sort];
  const direction = dir === "asc" ? "ASC" : "DESC";
  const order =
    column + " " + direction + (column === "id" ? "" : ", id " + direction);
  return transaction(async (db) => {
    const args = [q, status, reason];
    const total = Number(
      (await db.query("SELECT count(*)" + source, args)).rows[0].count,
    );
    const result = await db.query<Row>(
      "SELECT *" + source + " ORDER BY " + order + " LIMIT $4 OFFSET $5",
      [...args, pageSize, (page - 1) * pageSize],
    );
    return {
      data: result.rows.map(mapRequest),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }, true);
}
export async function visible(db: PoolClient, id: number, lock = false) {
  const { rows } = await db.query<Row>(
    "SELECT * FROM requests WHERE id=$1 AND removed_at IS NULL" +
      (lock ? " FOR UPDATE" : ""),
    [id],
  );
  if (!rows[0])
    throw new Refusal(404, "NOT_FOUND", "This request is no longer available.");
  return rows[0];
}
export function detail(id: number) {
  return transaction(async (db) => {
    const parent = await visible(db, id);
    const notes = await db.query<NoteRow>(
      "SELECT * FROM notes WHERE request_id=$1 ORDER BY created_at,id",
      [id],
    );
    return { ...mapRequest(parent), notes: notes.rows.map(mapNote) };
  }, true);
}
