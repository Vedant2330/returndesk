import "server-only";
import type { z } from "zod";
import type { edit, Intake, Transition } from "@/domain/schemas";
import { policy, statusLabels } from "@/domain/policy";
import { toPaise } from "@/domain/money";
import { transaction, database } from "./db";
import { mapRequest, mapNote, type Row, type NoteRow } from "./map";
import { Refusal } from "./errors";
import { visible } from "./queries";

function intakeValues(v: Intake) {
  return [
    v.customerName,
    v.customerEmail,
    v.orderNumber,
    v.sku,
    v.itemName,
    v.quantity,
    v.reason,
  ];
}
export async function create(v: Intake) {
  // The partial index arbitrates even when two transactions see no existing row.
  const result = await database().query<Row>(
    `INSERT INTO requests
 (customer_name,customer_email,order_number,sku,item_name,quantity,reason)
 VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    intakeValues(v),
  );
  return mapRequest(result.rows[0]);
}

function checkVersion(row: Row, expected?: number) {
  if (expected !== undefined && expected !== row.version)
    throw new Refusal(
      409,
      "STALE_VERSION",
      "This request changed while you were working. Review the latest details.",
    );
}

export function correct(id: number, changes: z.infer<typeof edit>) {
  return transaction(async (db) => {
    const current = await visible(db, id, true);
    if (!policy[current.status].edit)
      throw new Refusal(
        409,
        "REQUEST_LOCKED",
        "Details are locked after a decision. You can still add a note.",
      );
    checkVersion(current, changes.expectedVersion);
    const values = intakeValues({ ...mapRequest(current), ...changes });
    const result = await db.query<Row>(
      `UPDATE requests SET
 customer_name=$1,customer_email=$2,order_number=$3,sku=$4,item_name=$5,quantity=$6,reason=$7,
 version=version+1,updated_at=clock_timestamp() WHERE id=$8 AND removed_at IS NULL RETURNING *`,
      [...values, id],
    );
    return mapRequest(result.rows[0]);
  });
}
export function move(id: number, command: Transition) {
  return transaction(async (db) => {
    const row = await visible(db, id, true);
    if (!policy[row.status].targets.includes(command.to))
      throw new Refusal(
        409,
        "INVALID_TRANSITION",
        "Cannot move from " +
          statusLabels[row.status] +
          " to " +
          statusLabels[command.to] +
          ". Review the latest request.",
      );
    checkVersion(row, command.expectedVersion);
    // Only approval supplies new decision fields. Completion carries both values forward.
    const resolution =
      command.to === "approved" ? command.resolution : row.resolution;
    const paise =
      command.to === "approved"
        ? command.refundAmount
          ? toPaise(command.refundAmount)
          : null
        : row.refund_paise;
    const result = await db.query<Row>(
      `UPDATE requests SET status=$2,resolution=$3,refund_paise=$4,
 version=version+1,updated_at=clock_timestamp() WHERE id=$1 AND removed_at IS NULL RETURNING *`,
      [id, command.to, resolution, paise],
    );
    return mapRequest(result.rows[0]);
  });
}
export function remove(id: number) {
  return transaction(async (db) => {
    const row = await visible(db, id, true);
    if (!policy[row.status].remove)
      throw new Refusal(
        409,
        "REMOVAL_FORBIDDEN",
        "Only Open or Rejected requests can be removed.",
      );
    // Visibility changes independently of status. Removed Open still holds its key.
    await db.query(
      "UPDATE requests SET removed_at=clock_timestamp(),updated_at=clock_timestamp(),version=version+1 WHERE id=$1 AND removed_at IS NULL",
      [id],
    );
  });
}
export function append(id: number, body: string) {
  return transaction(async (db) => {
    await visible(db, id, true);
    const result = await db.query<NoteRow>(
      "INSERT INTO notes(request_id,body) VALUES($1,$2) RETURNING *",
      [id, body],
    );
    return mapNote(result.rows[0]);
  });
}
