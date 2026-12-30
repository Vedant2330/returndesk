import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export const states = [
  "open",
  "in_review",
  "approved",
  "rejected",
  "completed",
];
export const approval = {
  to: "approved",
  resolution: "refund",
  refundAmount: "10.05",
};
export const sample = () => ({
  customerName: "Test Customer",
  customerEmail: "qa@example.com",
  orderNumber: "QA-" + randomUUID().toUpperCase(),
  sku: "MUG",
  itemName: "Stoneware mug",
  quantity: 1,
  reason: "damaged",
});

export async function call(
  method,
  path,
  body,
  expected,
  code,
  media = "application/json",
) {
  const res = await fetch(process.env.TEST_BASE_URL + "/api/requests" + path, {
    method,
    redirect: "error",
    headers: { "Content-Type": media },
    body: typeof body === "string" ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  const text = await res.text();
  if (expected)
    assert.equal(
      res.status,
      expected,
      method + " " + path + " " + text.slice(0, 200),
    );
  assert.match(res.headers.get("cache-control"), /no-store/);
  if (res.status === 204 || method === "HEAD") {
    assert.equal(text, "");
    return { status: res.status };
  }
  assert.match(res.headers.get("content-type"), /application\/json/);
  const { data, meta, error } = JSON.parse(text);
  if (!res.ok) {
    assert(error.message && error.code);
    if (code) assert.equal(error.code, code);
    if (res.status === 405) assert(res.headers.get("allow"));
  } else {
    assert(data);
    if (res.status === 201 && path === "")
      assert.equal(res.headers.get("location"), "/api/requests/" + data.id);
  }
  return { data, meta, error, status: res.status };
}
export const move = (id, cmd, status = 200, code) =>
  call("POST", "/" + id + "/transitions", cmd, status, code);
export async function fixture(state = "open", input = sample()) {
  let { data: r } = await call("POST", "", input, 201);
  const steps = {
    open: [],
    in_review: [{ to: "in_review" }],
    approved: [{ to: "in_review" }, approval],
    completed: [{ to: "in_review" }, approval, { to: "completed" }],
    rejected: [{ to: "in_review" }, { to: "rejected" }],
  };
  for (const cmd of steps[state]) r = (await move(r.id, cmd)).data;
  return r;
}
