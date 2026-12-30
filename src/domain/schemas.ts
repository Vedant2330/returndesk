import { z } from "zod";
import { statuses, reasons } from "./policy";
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
