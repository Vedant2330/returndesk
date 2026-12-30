export const invoiceKeys = [
  "customerName",
  "customerEmail",
  "orderNumber",
  "itemName",
  "sku",
  "quantity",
] as const;
export type InvoiceKey = (typeof invoiceKeys)[number];
export type Suggestions = Record<InvoiceKey, string>;
type Item = Pick<Suggestions, "itemName" | "sku" | "quantity">;
type Shared = Omit<Suggestions, keyof Item>;

const labels = {
  customerName: /customer(?: name)?|buyer(?: name)?|bill to/,
  customerEmail: /(?:customer |buyer )?e-?mail(?: address)?/,
  orderNumber: /order (?:number|id|no\.?)|order(?=\s*#)/,
  itemName: /(?:item|product)(?: name)?/,
  sku: /sku/,
  quantity: /quantity|qty\.?/,
  // These delimit values, but never supply suggestions.
  boundary:
    /invoice(?: number| id| no\.?)?|date|unit price|price|amount|total(?: paid)?|tax|reason|status|resolution|refund|phone|address/,
};
type Label = keyof typeof labels;
const labelPattern = Object.entries(labels)
  .map(([name, pattern]) => `(?<${name}>${pattern.source})`)
  .join("|");
const token = new RegExp(
  `(?:^|\\s)(?:${labelPattern})(?=\\s|[:#]|$)(?:\\s*[:#])?`,
  "gi",
);

function* fields(text: string) {
  for (const line of text.split(/[\r\n]+/)) {
    const matches = [
      ...line
        .trim()
        .replace(/[ \t]+/g, " ")
        .matchAll(token),
    ].filter(
      (match) =>
        // A bare label in the middle of a name may just be a word ("Test Buyer").
        match.index === 0 ||
        /[:#]$/.test(match[0]) ||
        /^ (?:unit price|price|qty\.?|quantity|sku|total)$/i.test(match[0]),
    );
    if (matches[0]?.index !== 0) continue;
    for (const [i, match] of matches.entries()) {
      const key = (Object.keys(labels) as Label[]).find(
        (name) => match.groups?.[name],
      );
      if (!key || key === "boundary") continue;
      const value = match.input
        .slice(match.index + match[0].length, matches[i + 1]?.index)
        .trim();
      yield { key, value };
    }
  }
}

export function parseInvoice(text: string) {
  const shared: Shared = {
    customerName: "",
    customerEmail: "",
    orderNumber: "",
  };
  const seen = new Set<keyof Shared>();
  const items: Item[] = [];
  let item: Item | undefined;
  let ambiguous = false;
  const used = new Set<keyof Item>();
  for (const { key, value } of fields(text)) {
    if (
      key === "customerName" ||
      key === "customerEmail" ||
      key === "orderNumber"
    ) {
      shared[key] = seen.has(key) ? "" : value;
      seen.add(key);
      continue;
    }
    // Never carry an orphan or repeated SKU/quantity into another product.
    if (key === "itemName" || !item) {
      if (item && !used.has("itemName")) ambiguous = true;
      item = { itemName: "", sku: "", quantity: "" };
      items.push(item);
      used.clear();
    }
    if (used.has(key)) ambiguous = true;
    used.add(key);
    item[key] = key === "quantity" && !/^\d+$/.test(value) ? "" : value;
  }
  return { shared, items: ambiguous ? [] : items };
}

export type Dirty = Partial<Record<InvoiceKey, boolean>>;
export type Choices = Partial<
  Record<InvoiceKey, false | { current: string; suggestion: string }>
>;

// A confirmation covers only the exact pair the agent saw. A later edit
// invalidates it, including a deliberate clear or typing the default 1 again.
export function approvedValues(
  draft: Suggestions,
  dirty: Dirty,
  suggestions: Suggestions,
  choices: Choices,
  uncertain: boolean,
) {
  const patch: Partial<Suggestions> = {};
  for (const key of invoiceKeys) {
    const choice = choices[key];
    const value = suggestions[key];
    if (!value.trim() || choice === false) continue;
    const confirmed =
      choice && choice.current === draft[key] && choice.suggestion === value;
    if (confirmed || (!uncertain && (!dirty[key] || value === draft[key])))
      patch[key] = value;
  }
  return patch;
}
