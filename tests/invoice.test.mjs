import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { approvedValues, parseInvoice } from "../src/domain/invoice.ts";
import expected from "./invoices/expected.json" with { type: "json" };

function transcript(name) {
  return readFileSync(
    new URL("./invoices/" + name + ".ocr.txt", import.meta.url),
    "utf8",
  );
}
for (const [name, { items, ...shared }] of Object.entries(expected)) {
  test("Labelled OCR output: " + name, () => {
    assert.deepEqual(parseInvoice(transcript(name)), {
      shared,
      items: items.map((item) => ({
        ...item,
        quantity: String(item.quantity),
      })),
    });
  });
}
test("Changing a scan changes the order without repairing ambiguous characters", () => {
  const text = transcript("single").replace("WEB-7526", "O0_I1-8");
  assert.equal(parseInvoice(text).shared.orderNumber, "O0_I1-8");
});
test("Order variants, same-line labels and punctuation", () => {
  for (const label of ["Order ID:", "Order #", "order no."]) {
    const result = parseInvoice(
      `${label} A-1_4\nProduct: Silk mask SKU: X_01 Qty: 3 Unit price: 24`,
    );
    assert.equal(result.shared.orderNumber, "A-1_4");
    assert.deepEqual(result.items, [
      { itemName: "Silk mask", sku: "X_01", quantity: "3" },
    ]);
  }
});
test("No invoice number, unlabelled text or next line fills missing fields", () => {
  const result = parseInvoice(
    "Invoice number: 5846\nCustomer name:\nVera\nReason: Damaged\nItem: Bag\nQuantity: Unit price: 699",
  );
  assert.deepEqual(result.shared, {
    customerName: "",
    customerEmail: "",
    orderNumber: "",
  });
  assert.deepEqual(result.items, [{ itemName: "Bag", sku: "", quantity: "" }]);
});
test("Bad quantities never yield a partial number or price", () => {
  for (const value of ["", "-1", "1.5", "O2", "1e3", "2 x 3", "two"]) {
    assert.equal(
      parseInvoice("Qty: " + value + " Unit price: 499").items[0].quantity,
      "",
    );
  }
});
test("Ambiguous labels and broken groups do not combine product rows", () => {
  for (const text of [
    "Item: Bag\nSKU: A\nSKU: B",
    "Qty: 2\nItem: Bag\nSKU: B",
    "Product: Bag Qty: 1 Qty: 2",
  ]) {
    const result = parseInvoice(
      "Order ID: 1\nOrder ID: 2\nBuyer: Test\n" + text,
    );
    assert.equal(result.shared.customerName, "Test");
    assert.equal(result.shared.orderNumber, "");
    assert.deepEqual(result.items, []);
  }
});
const empty = {
  customerName: "",
  customerEmail: "",
  orderNumber: "",
  itemName: "",
  sku: "",
  quantity: "1",
};
const { shared, items } = parseInvoice(transcript("single"));
const suggestions = { ...shared, ...items[0] };
test("Apply accepts an untouched quantity, respects exclusions and never supplies reason", () => {
  const draft = { ...empty, reason: "damaged" };
  const patch = approvedValues(
    draft,
    {},
    { ...suggestions, reason: "wrong_item" },
    { sku: false },
    false,
  );
  assert.deepEqual(
    { ...draft, ...patch },
    { ...suggestions, sku: "", reason: "damaged" },
  );
});
test("Keep deliberate clears and a manually restored 1", () => {
  const patch = approvedValues(
    empty,
    { quantity: true, customerName: true },
    suggestions,
    {},
    false,
  );
  assert.equal(patch.quantity, undefined);
  assert.equal(patch.customerName, undefined);
});
test("Conflict approval expires if the draft or suggestion changes", () => {
  const approve = (name, suggestion) =>
    approvedValues(
      { ...empty, customerName: name },
      { customerName: true },
      { ...suggestions, customerName: suggestion },
      { customerName: { current: "Mine", suggestion: "Scanned" } },
      false,
    ).customerName;
  assert.equal(approve("Mine", "Scanned"), "Scanned");
  assert.equal(approve("Later", "Scanned"), undefined);
  assert.equal(approve("Mine", "Updated"), undefined);
});
test("Low confidence requires individual opt-in", () => {
  assert.deepEqual(
    approvedValues(
      empty,
      {},
      suggestions,
      { quantity: { current: "1", suggestion: "2" } },
      true,
    ),
    { quantity: "2" },
  );
});

test("Bare label words can be part of a name and a price still ends quantity", () => {
  const { shared, items } = parseInvoice(
    "Customer name: Test Buyer\nItem: Travel Phone Case\nQty: 5 Unit price 200",
  );
  assert.equal(shared.customerName, "Test Buyer");
  assert.equal(items[0].itemName, "Travel Phone Case");
  assert.equal(items[0].quantity, "5");
});
