import assert from "node:assert/strict";
export async function readChecks(base) {
  const get = async (path = "", status = 200, method = "GET") => {
    const r = await fetch(base + "/api" + path, { method, redirect: "error" });
    assert.equal(r.status, status, path);
    assert.match(r.headers.get("cache-control"), /no-store/);
    if (method === "HEAD" || status === 204) {
      assert.equal(await r.text(), "");
      return r.headers;
    }
    assert.match(r.headers.get("content-type"), /application\/json/);
    const payload = await r.json();
    if (status >= 400) assert(payload.error.code && payload.error.message);
    return payload;
  };
  const list = (q) => get("/requests?" + q);
  const first = await list("");
  assert.deepEqual(first.meta, {
    total: 40,
    totalPages: 4,
    page: 1,
    pageSize: 10,
  });
  assert.equal(first.data.length, 10);
  assert.equal(new Set(first.data.map((r) => r.status)).size, 5);
  assert(!("notes" in first.data[0]));
  const id = first.data[0].id;
  const { data } = await get("/requests/" + id);
  assert.equal(data.notes.length, 2);
  assert(data.notes[0].createdAt < data.notes[1].createdAt);
  for (const [q, n] of [
    ["q=or-4812", 3],
    ["q=" + data.reference, 1],
    ["q=%25", 0],
    ["q=_", 0],
    ["q=NoSuchOrder", 0],
    ["q=", 40],
    ["status=open", 12],
    ["reason=damaged", 11],
    ["q=OR-4812&status=in_review&reason=damaged", 1],
  ])
    assert.equal((await list(q)).meta.total, n, q);
  for (const q of ["iRA", "sen%40example"])
    assert((await list("q=" + q)).data.some((r) => r.id === id));
  assert.equal((await list("status=open&page=2")).data.length, 2);
  const beyond = await list("page=6");
  assert.equal(beyond.meta.total, 40);
  assert.deepEqual(beyond.data, []);
  for (const sort of ["createdAt", "reference", "customerName"]) {
    const ordered = async (dir) =>
      (await list("pageSize=50&sort=" + sort + "&dir=" + dir)).data.map(
        (r) => r.id,
      );
    assert.deepEqual(await ordered("asc"), (await ordered("desc")).reverse());
  }
  for (const suffix of [
    "?page=0",
    "?page=01",
    "?status=no",
    "?dir=no",
    "?q=a&q=b",
    "?pageSize=15",
    "?foo=x",
    "?q=%00",
    "?q=%FF",
    "?q=" + "x".repeat(2050),
    "/0",
    "/01",
    "/2147483648",
    "/a",
    "/" + id + "?a=1",
  ])
    await get("/requests" + suffix, 400);
  await get("/requests/" + id, 405, "PUT");
  await get("/requests/" + id, 200, "HEAD");
  assert.match(
    (await get("/requests", 204, "OPTIONS")).get("allow"),
    /GET,.*HEAD/,
  );
  for (const url of ["", "/unknown", "/requests/" + id + "/notes/1"])
    await get(url, 404);
}
