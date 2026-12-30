import type { ReturnRequest, Note } from "@/domain/types";
import { fromPaise } from "@/domain/money";
export type Row = {
  id: number;
  reference: string;
  version: number;
  customer_name: string;
  customer_email: string;
  order_number: string;
  sku: string;
  item_name: string;
  quantity: number;
  reason: ReturnRequest["reason"];
  status: ReturnRequest["status"];
  resolution: ReturnRequest["resolution"];
  refund_paise: string | null;
  created_at: Date;
  updated_at: Date;
};
export type NoteRow = {
  id: number;
  request_id: number;
  body: string;
  created_at: Date;
};
export function mapRequest(r: Row): ReturnRequest {
  return {
    id: r.id,
    reference: r.reference,
    version: r.version,
    customerName: r.customer_name,
    customerEmail: r.customer_email,
    orderNumber: r.order_number,
    sku: r.sku,
    itemName: r.item_name,
    quantity: r.quantity,
    reason: r.reason,
    status: r.status,
    resolution: r.resolution,
    refundAmount: r.refund_paise === null ? null : fromPaise(r.refund_paise),
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
  };
}
export function mapNote(r: NoteRow): Note {
  return {
    id: r.id,
    requestId: r.request_id,
    body: r.body,
    createdAt: r.created_at.toISOString(),
  };
}
