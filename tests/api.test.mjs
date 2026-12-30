import { races } from "./races.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { localDatabase, checkSeed } from "./database.mjs";
import { readChecks, tiedRecords } from "./read.mjs";
import { states, sample, call, move, fixture, approval } from "./fixtures.mjs";
const base = process.env.TEST_BASE_URL;
const db = localDatabase();
const row = async (id) =>
  (
    await db.query(
      "SELECT r.*,(SELECT count(*)::int FROM notes WHERE request_id=r.id) note_count FROM requests r WHERE id=$1",
      [id],
    )
  ).rows[0];
const invalid = "VALIDATION_ERROR",
  duplicate = "DUPLICATE_LIVE_ITEM";
test("Local production server and PostgreSQL", async (t) => {
  await db.connect();
  t.after(() => db.end());
  assert.equal(
    (await db.query("SELECT current_database() db")).rows[0].db,
    "returndesk_test",
  );
  await checkSeed(db);
  await readChecks(base);
  // Confirm that HTTP can read a nonce written only to our disposable DB
  // before sending even the first POST.
  const marker = sample().orderNumber;
  const {
    rows: [probe],
  } = await db.query(
    "INSERT INTO notes (request_id, body) SELECT min(id), $1 FROM requests RETURNING request_id",
    [marker],
  );
  const observed = await call("GET", "/" + probe.request_id, undefined, 200);
  assert(
    observed.data.notes.some((n) => n.body === marker),
    "Wrong test server",
  );
  const sentinel = await fixture();
  assert.equal(
    (await row(sentinel.id)).order_number,
    sentinel.orderNumber,
    "Server and test client must use the same DB",
  );
  await t.test("L2 N2 stable ties and combined filters", () =>
    tiedRecords(db, base),
  );
  let i = 0;
  for (const from of states)
    for (const to of states) {
      const n = ++i;
      await t.test(
        "T" + String(n).padStart(2, "0") + " " + from + " to " + to,
        async () => {
          const r = await fixture(from),
            before = await row(r.id);
          const ok = [2, 8, 9, 15].includes(n);
          const cmd = {
            to,
            expectedVersion: r.version,
            ...(to === "approved" ? { resolution: "replacement" } : {}),
          };
          const { data } = await move(
            r.id,
            cmd,
            ok ? 200 : 409,
            ok ? undefined : "INVALID_TRANSITION",
          );
          const after = await row(r.id);
          if (!ok) return assert.deepEqual(after, before);
          assert.equal(after.status, to);
          assert.equal(after.version, r.version + 1);
          assert.equal(data.version, after.version);
          assert.equal(
            after.resolution,
            n === 8 ? "replacement" : before.resolution,
          );
          assert.equal(after.refund_paise, before.refund_paise);
          if (n === 15) assert.equal(data.refundAmount, "10.05");
        },
      );
    }
  await t.test(
    "C1 C2 C3 creation, strict validation and canonical keys",
    async () => {
      for (const reason of [
        "damaged",
        "size_issue",
        "wrong_item",
        "not_as_described",
        "changed_mind",
      ]) {
        const v = {
          ...sample(),
          reason,
          quantity: reason === "damaged" ? 9999 : 1,
          sku: " abc_d-1 ",
        };
        const r = await fixture("open", {
          ...v,
          orderNumber: " " + v.orderNumber.toLowerCase() + " ",
        });
        assert.equal(r.reference, "RD-" + r.id);
        assert.equal(r.version, 1);
        assert.equal(r.status, "open");
        assert.equal(r.sku, "ABC_D-1");
        assert.equal(r.orderNumber, v.orderNumber);
      }
      const input = sample();
      for (const patch of [
        { customerName: undefined },
        { customerName: " " },
        { customerName: "a".repeat(101) },
        { itemName: "a\0" },
        { customerName: "\ud800" },
        { customerEmail: "bad" },
        { sku: "A B" },
        { reason: "no" },
        ...[0, -1, 1.5, "1", null, 10000].map((quantity) => ({ quantity })),
        ...["reference", "id", "status", "createdAt", "version", "other"].map(
          (k) => ({ [k]: 1 }),
        ),
      ]) {
        const { error } = await call(
          "POST",
          "",
          { ...input, ...patch },
          422,
          invalid,
        );
        assert(error.fields);
      }
      assert.equal(
        (
          await db.query("SELECT 1 FROM requests WHERE order_number=$1", [
            input.orderNumber,
          ])
        ).rowCount,
        0,
      );
    },
  );
  await t.test(
    "Required fields identify missing, null and blank values",
    async () => {
      const messages = {
        customerName: ["Customer name is required."],
        customerEmail: ["Customer email is required."],
        orderNumber: ["Order number is required."],
        sku: ["SKU is required."],
        itemName: ["Item name is required."],
        quantity: ["Quantity is required."],
        reason: ["Reason is required."],
      };
      const r = await fixture("in_review");
      const path = "/" + r.id;
      for (const value of [undefined, null, "", "  "]) {
        const input = Object.fromEntries(
          Object.keys(messages).map((k) => [k, value]),
        );
        const { error } = await call("POST", "", input, 422, invalid);
        assert.deepEqual(error.fields, messages);
        assert.equal(error.message, messages.customerName[0]);
        for (const [suffix, body, field, message] of [
          ["/notes", { body: value }, "body", "Note is required."],
          ["/transitions", { to: value }, "to", "Target status is required."],
          [
            "/transitions",
            { to: "approved", resolution: value },
            "resolution",
            "Resolution is required.",
          ],
          [
            "/transitions",
            { ...approval, refundAmount: value },
            "refundAmount",
            "Refund amount is required.",
          ],
        ]) {
          const result = await call("POST", path + suffix, body, 422, invalid);
          assert.deepEqual(result.error.fields, { [field]: [message] });
        }
      }
      const edit = await call("PATCH", path, { sku: " " }, 422, invalid);
      assert.deepEqual(edit.error.fields, { sku: messages.sku });
      const malformed = await call(
        "PATCH",
        path,
        { customerEmail: "bad" },
        422,
        invalid,
      );
      assert.deepEqual(malformed.error.fields, {
        customerEmail: ["Enter a valid email address."],
      });
    },
  );
  await t.test(
    "A1–A4 exact INR, required resolution, forbidden amount and unrelated keys",
    async () => {
      for (const [refundAmount, fixed, paise] of [
        ["0.01", "0.01", "1"],
        ["2", "2.00", "200"],
        ["2.5", "2.50", "250"],
        ["99999999.99", "99999999.99", "9999999999"],
        [0.01, "0.01", "1"],
        [2, "2.00", "200"],
        [12.34, "12.34", "1234"],
        [99999999.99, "99999999.99", "9999999999"],
      ]) {
        const r = await fixture("in_review");
        assert.equal(
          (await move(r.id, { ...approval, refundAmount })).data.refundAmount,
          fixed,
        );
        assert.equal(
          (await move(r.id, { to: "completed" })).data.refundAmount,
          fixed,
        );
        assert.equal((await row(r.id)).refund_paise, paise);
      }
      const r = await fixture("in_review"),
        before = await row(r.id);
      for (const resolution of [undefined, null, "cash"])
        await move(r.id, { to: "approved", resolution }, 422, invalid);
      for (const refundAmount of [
        undefined,
        null,
        0,
        "0",
        "0.00",
        "-1",
        ".5",
        "1.001",
        "1e2",
        "100000000",
        -1,
        1.001,
        100000000,
        true,
        [1],
        "01",
        " 1",
      ])
        await move(r.id, { ...approval, refundAmount }, 422, invalid);
      for (const to of ["in_review", "rejected", "completed"]) {
        const target = await fixture(
          to === "completed"
            ? "approved"
            : to === "rejected"
              ? "in_review"
              : "open",
        );
        for (const field of [{ resolution: "refund" }, { refundAmount: "1" }])
          await move(target.id, { to, ...field }, 422, invalid);
        const result = await move(target.id, { to, refundAmount: null });
        assert.equal(result.data.refundAmount, target.refundAmount);
      }
      assert.deepEqual(await row(r.id), before);
      for (const resolution of ["replacement", "store_credit"]) {
        const x = await fixture("in_review");
        for (const refundAmount of [1, "1", ""]) {
          const { error } = await move(
            x.id,
            { to: "approved", resolution, refundAmount },
            422,
            invalid,
          );
          assert.deepEqual(error.fields.refundAmount, [
            "Only refunds can include an amount.",
          ]);
        }
        await move(x.id, { to: "approved", resolution, refundAmount: null });
        assert.equal((await row(x.id)).refund_paise, null);
        assert.equal(
          (await move(x.id, { to: "completed" })).data.resolution,
          resolution,
        );
      }
    },
  );
  await t.test(
    "B1–B4 E1–E4 N1 M1–M3 uniqueness, edit locks, notes and visibility",
    async () => {
      for (const state of states) {
        const input = sample(),
          r = await fixture(state, input),
          path = "/" + r.id;
        const prev = await row(r.id);
        await call("POST", path + "/notes", { body: "  A note  " }, 201);
        const detail = (await call("GET", path, undefined, 200)).data;
        assert.equal(detail.notes.length, 1);
        assert.equal(detail.notes[0].body, "A note");
        assert.deepEqual(await row(r.id), { ...prev, note_count: 1 });
        const closed = ["rejected", "completed"].includes(state);
        if (!["open", "rejected"].includes(state))
          await call("DELETE", path, undefined, 409, "REMOVAL_FORBIDDEN");
        if (closed) await fixture("open", input);
        await call(
          "POST",
          "",
          {
            ...input,
            sku: " mug ",
            quantity: 2,
            customerEmail: "other@example.com",
          },
          409,
          duplicate,
        );
        if (state === "open" || state === "in_review") {
          const changes = {
            ...sample(),
            customerName: "New Name",
            customerEmail: "new@example.com",
            sku: "NEW",
            quantity: 4,
            itemName: "Tea",
            reason: "wrong_item",
          };
          const x = (
            await call(
              "PATCH",
              path,
              { ...changes, expectedVersion: r.version },
              200,
            )
          ).data;
          for (const [k, v] of Object.entries(changes)) assert.equal(x[k], v);
          assert.equal(x.reference, r.reference);
          assert.equal(x.version, r.version + 1);
        } else {
          for (const patch of [
            { customerEmail: "next@example.com" },
            { quantity: 2 },
            { orderNumber: "DIFF" },
            { reason: "changed_mind" },
          ])
            await call(
              "PATCH",
              path,
              { ...patch, expectedVersion: 1 },
              409,
              "REQUEST_LOCKED",
            );
          assert.deepEqual(await row(r.id), { ...prev, note_count: 1 });
        }
      }
      const original = sample(),
        r = await fixture("open", original);
      await fixture("open", { ...original, sku: "DIFF" });
      await fixture("open");
      const before = await row(r.id);
      await call(
        "PATCH",
        "/" + r.id,
        { sku: "diff", customerName: "Changed" },
        409,
        duplicate,
      );
      for (const patch of [
        {},
        { expectedVersion: 1 },
        { status: "approved" },
        { resolution: "refund" },
        { removedAt: 1 },
        { notes: [] },
      ])
        await call("PATCH", "/" + r.id, patch, 422, invalid);
      assert.deepEqual(await row(r.id), before);
      for (const state of ["open", "rejected"]) {
        const input = sample(),
          x = await fixture(state, input),
          path = "/" + x.id;
        await call("POST", path + "/notes", { body: "Retain" }, 201);
        await call("DELETE", path, undefined, 204);
        const hidden = await row(x.id);
        assert(hidden.removed_at);
        assert.equal(hidden.note_count, 1);
        assert.equal(
          (await call("GET", "?q=" + x.reference, undefined, 200)).meta.total,
          0,
        );
        for (const target of [path, "/2147483647"])
          for (const [method, suffix, body] of [
            ["GET", ""],
            ["PATCH", "", { quantity: 1 }],
            ["DELETE", ""],
            ["POST", "/notes", { body: "No" }],
            ["POST", "/transitions", { to: "in_review" }],
          ])
            await call(method, target + suffix, body, 404, "NOT_FOUND");
        assert.deepEqual(await row(x.id), hidden);
        await call(
          "POST",
          "",
          input,
          state === "open" ? 409 : 201,
          state === "open" ? duplicate : undefined,
        );
      }
    },
  );
  await t.test(
    "N3 N4 P1–P3 note retention, byte limits and methods",
    async () => {
      const r = await fixture(),
        path = "/" + r.id + "/notes";
      for (const body of [null, " ", "A".repeat(2001)])
        await call("POST", path, { body }, 422, invalid);
      const n = (await call("POST", path, { body: "🙂".repeat(2000) }, 201))
        .data;
      for (const method of ["PATCH", "DELETE"]) {
        await call(method, path, undefined, 405, "METHOD_NOT_ALLOWED");
        await call(
          method,
          path + "/" + n.id,
          undefined,
          404,
          "ROUTE_NOT_FOUND",
        );
      }
      assert.equal((await row(r.id)).note_count, 1);
      await call("HEAD", path, undefined, 405);
      await call("POST", "", "{", 400, "MALFORMED_JSON");
      await call("POST", "", undefined, 400, "MALFORMED_JSON");
      await call(
        "POST",
        "",
        sample(),
        415,
        "UNSUPPORTED_MEDIA_TYPE",
        "text/plain",
      );
      await call(
        "POST",
        "",
        { name: "🙂".repeat(9000) },
        413,
        "PAYLOAD_TOO_LARGE",
      );
      await call("DELETE", "/" + r.id, {}, 422, invalid);
    },
  );
  await races(t, db, row);
});
