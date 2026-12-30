import type { Status, reasons, resolutions } from "./policy";
export type ReturnRequest = {
  id: number;
  reference: string;
  version: number;
  customerName: string;
  customerEmail: string;
  orderNumber: string;
  sku: string;
  itemName: string;
  quantity: number;
  reason: (typeof reasons)[number];
  status: Status;
  resolution: (typeof resolutions)[number] | null;
  refundAmount: string | null;
  createdAt: string;
  updatedAt: string;
};
export type Note = {
  id: number;
  requestId: number;
  body: string;
  createdAt: string;
};
export type DetailData = ReturnRequest & { notes: Note[] };
export type Results = {
  data: ReturnRequest[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
};
export type Problem = {
  code: string;
  message: string;
  fields?: Record<string, string[]>;
};
