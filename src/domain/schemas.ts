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

const identifier = (length: number) =>
  clean(1, length)
    .regex(
      /^[A-Za-z0-9][A-Za-z0-9_-]*$/,
      "Start with a letter or digit. Use only letters, digits, hyphens and underscores.",
    )
    .toUpperCase();
export const intake = z.strictObject({
  customerName: clean(1, 100),
  customerEmail: clean(3, 254).pipe(z.email("Enter a valid email address.")),
  orderNumber: identifier(40),
  sku: identifier(48),
  itemName: clean(1, 140),
  quantity: z.number({ error: "Enter a whole number." }).int().min(1).max(9999),
  reason: z.enum(reasons, { error: "Choose a reason." }),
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
export const note = z.strictObject({ body: clean(1, 2000, true) });

const amountMessage =
  "Enter a positive INR amount up to 99999999.99 with at most two decimals.";
export const amount = z
  .union([z.string(), z.number()], { error: amountMessage })
  .transform(String)
  .refine((s) => toPaise(s) !== null, amountMessage);
const approval = z
  .strictObject({
    to: z.literal("approved"),
    expectedVersion,
    resolution: z.enum(resolutions, {
      error: "Choose Refund, Replacement or Store Credit.",
    }),
    refundAmount: amount.nullish().transform((value) => value ?? undefined),
  })
  .superRefine((v, ctx) => {
    if (v.resolution === "refund" && v.refundAmount === undefined)
      ctx.addIssue({
        code: "custom",
        path: ["refundAmount"],
        message: amountMessage,
      });
    if (v.resolution !== "refund" && v.refundAmount !== undefined)
      ctx.addIssue({
        code: "custom",
        path: ["refundAmount"],
        message: "Only refunds can include an amount.",
      });
  });
export const transition = z.discriminatedUnion("to", [
  approval,
  z.strictObject({
    to: z.enum(statuses).exclude(["approved"]),
    expectedVersion,
    refundAmount: z.null().optional(),
  }),
]);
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
