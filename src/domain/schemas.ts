import { z } from "zod";
import { toPaise } from "./money";
import { statuses, reasons, resolutions } from "./policy";
const clean = (min: number, max: number, multiline = false) =>
  z
    .string({ error: "Enter text." })
    .refine(
      (s) =>
        s.isWellFormed() &&
        !s.includes("\0") &&
        (multiline || !/[\p{Cc}\u2028\u2029]/u.test(s)),
      "Remove invalid characters.",
    )
    .trim()
    .refine(
      (s) => Array.from(s).length >= min && Array.from(s).length <= max,
      "Enter " + min + " to " + max + " characters.",
    );
export const pathId = z
  .string()
  .regex(/^[1-9]\d{0,9}$/)
  .transform(Number)
  .pipe(z.int().max(2147483647));
export const listQuery = z.strictObject({
  q: clean(0, 100).default(""),
  status: z.enum(statuses).optional(),
  reason: z.enum(reasons).optional(),
  sort: z.enum(["createdAt", "reference", "customerName"]).default("createdAt"),
  dir: z.enum(["asc", "desc"]).default("desc"),
  page: z
    .string()
    .regex(/^[1-9]\d{0,5}$/)
    .transform(Number)
    .pipe(z.number().max(100000))
    .default(1),
  pageSize: z.enum(["10", "20", "50"]).transform(Number).default(10),
});
export type Criteria = z.infer<typeof listQuery>;

const missing = (value: unknown) =>
  value == null || (typeof value === "string" && !value.trim());

// Check presence before format so a blank field has one actionable error.
const required = <T extends z.ZodType>(label: string, schema: T) =>
  z
    .unknown()
    .refine((value) => !missing(value), label + " is required.")
    .pipe(schema)
    .describe(label);

const identifier = (length: number) =>
  clean(1, length)
    .regex(
      /^[A-Za-z0-9][A-Za-z0-9_-]*$/,
      "Start with a letter or digit. Use only letters, digits, hyphens and underscores.",
    )
    .toUpperCase();
export function draftQuantity(value: string) {
  return /^[0-9]+$/.test(value) ? Number(value) : value;
}

export const intake = z.strictObject({
  customerName: required("Customer name", clean(1, 100)),
  customerEmail: required(
    "Customer email",
    clean(3, 254).pipe(z.email("Enter a valid email address.")),
  ),
  orderNumber: required("Order number", identifier(40)),
  sku: required("SKU", identifier(48)),
  itemName: required("Item name", clean(1, 140)),
  quantity: required(
    "Quantity",
    z.number({ error: "Enter a whole number." }).int().min(1).max(9999),
  ),
  reason: required("Reason", z.enum(reasons, { error: "Choose a reason." })),
});
export type Intake = z.infer<typeof intake>;
const expectedVersion = z.int().positive().max(2147483647).optional();
export const edit = intake
  .partial()
  .extend({ expectedVersion })
  .refine(
    (obj) => Object.keys(obj).some((k) => k !== "expectedVersion"),
    "Change at least one intake field.",
  );
export const note = z.strictObject({
  body: required("Note", clean(1, 2000, true)),
});

function choiceError(key: string, label: string, invalid: string) {
  return ({ input }: { input?: unknown }) => {
    if (!input || typeof input !== "object") return "Send a transition object.";
    return missing(Reflect.get(input, key)) ? label + " is required." : invalid;
  };
}

const amountMessage =
  "Enter a positive INR amount up to 99999999.99 with at most two decimals.";
export const amount = required(
  "Refund amount",
  z
    .union([z.string(), z.number()], { error: amountMessage })
    .transform(String)
    .refine((s) => toPaise(s) !== null, amountMessage),
);
const noAmount = z
  .null({ error: "Only refunds can include an amount." })
  .optional()
  .transform(() => undefined);
const approval = z.strictObject({ to: z.literal("approved"), expectedVersion });
const decision = z.discriminatedUnion(
  "resolution",
  [
    approval.extend({ resolution: z.literal("refund"), refundAmount: amount }),
    approval.extend({
      resolution: z.enum(resolutions).exclude(["refund"]),
      refundAmount: noAmount,
    }),
  ],
  {
    error: choiceError(
      "resolution",
      "Resolution",
      "Choose Refund, Replacement or Store Credit.",
    ),
  },
);
export const transition = z.discriminatedUnion(
  "to",
  [
    decision,
    z.strictObject({
      to: z.enum(statuses).exclude(["approved"]),
      expectedVersion,
      refundAmount: noAmount,
    }),
  ],
  {
    error: choiceError("to", "Target status", "Choose a valid target status."),
  },
);
export type Transition = z.infer<typeof transition>;
export function fieldErrors(error: z.ZodError) {
  const fields: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_form");
    const message =
      issue.code === "unrecognized_keys"
        ? "Remove unexpected fields including " + issue.keys.join(", ") + "."
        : issue.message;
    (fields[key] ??= []).push(message);
  }
  return fields;
}
