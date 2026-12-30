import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { localDatabase } from "./database.mjs";
import { approval, fixture, sample, call } from "./fixtures.mjs";

const transition = (r, command) =>
  call("POST", "/" + r.id + "/transitions", {
    ...command,
    expectedVersion: r.version,
  });
const edit = (r, quantity) =>
  call("PATCH", "/" + r.id, { quantity, expectedVersion: r.version });
const statuses = (responses) => responses.map((r) => r.status).sort();
export async function races(t, db, row) {
  await t.test("X1 competing decisions commit once", async () => {
    for (const other of [approval, { to: "rejected" }]) {
      const r = await fixture("in_review");
      const outcomes = await Promise.all([
        transition(r, approval),
        transition(r, other),
      ]);
      assert.deepEqual(statuses(outcomes), [200, 409]);
      assert.equal(
        outcomes.find((x) => x.error).error.code,
        "INVALID_TRANSITION",
      );
      const result = await row(r.id);
      assert.equal(result.status, outcomes.find((x) => x.data).data.status);
      assert.equal(result.version, r.version + 1);
      assert.equal(
        result.refund_paise,
        result.status === "approved" ? "1005" : null,
      );
    }
  });
  await t.test(
    "X2 concurrent inserts and observed unique-index lock waits",
    async () => {
      const one = async (v) =>
        assert.equal(
          (
            await db.query(
              "SELECT id FROM requests WHERE order_number=$1 AND sku=$2",
              [v.orderNumber, v.sku],
            )
          ).rowCount,
          1,
        );
      const input = sample();
      const pair = await Promise.all([
        call("POST", "", input),
        call("POST", "", input),
      ]);
      assert.deepEqual(statuses(pair), [201, 409]);
      await one(input);
      const blocker = localDatabase();
      await blocker.connect();
      try {
        for (const commit of [true, false]) {
          const v = sample();
          await blocker.query("BEGIN");
          await blocker.query(
            `INSERT INTO requests(customer_name,customer_email,item_name,quantity,order_number,sku,reason)
 VALUES ('Test','test@example.com','Cup',1,$1,$2,'damaged')`,
            [v.orderNumber, v.sku],
          );
          const response = call("POST", "", v);
          // Verify an HTTP transaction is actually waiting on this backend, then release it.
          let waiting = false;
          for (let attempt = 0; attempt < 100 && !waiting; attempt++) {
            await delay(15);
            const result = await db.query(
              "SELECT 1 FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))",
              [blocker.processID],
            );
            waiting = !!result.rowCount;
          }
          await blocker.query(commit ? "COMMIT" : "ROLLBACK");
          const received = await response;
          assert(waiting, "No lock wait observed");
          assert.equal(received.status, commit ? 409 : 201);
          if (commit) assert.equal(received.error.code, "DUPLICATE_LIVE_ITEM");
          await one(v);
        }
      } finally {
        await blocker.end();
      }
    },
  );
  await t.test(
    "X3 visibility serializes with review and note append",
    async () => {
      for (const note of [false, true]) {
        const r = await fixture(),
          path = "/" + r.id;
        const [remove, other] = await Promise.all([
          call("DELETE", path),
          note
            ? call("POST", path + "/notes", { body: "Concurrent note" })
            : transition(r, { to: "in_review" }),
        ]);
        const result = await row(r.id);
        if (remove.status === 204) {
          assert(result.removed_at);
          assert.equal(result.status, "open");
          assert((note && other.status === 201) || other.status === 404);
          assert.equal(result.note_count, other.status === 201 ? 1 : 0);
        } else {
          assert(!note);
          assert.equal(remove.error.code, "REMOVAL_FORBIDDEN");
          assert.equal(remove.status, 409);
          assert.equal(other.status, 200);
          assert.equal(result.status, "in_review");
          assert.equal(result.removed_at, null);
        }
      }
    },
  );
  await t.test(
    "X4 stale edits, stale decisions and policy precedence",
    async () => {
      for (const decision of [true, false]) {
        const r = await fixture("in_review");
        const pair = await Promise.all([
          edit(r, 2),
          decision ? transition(r, approval) : edit(r, 3),
        ]);
        assert.deepEqual(statuses(pair), [200, 409]);
        const winner = pair.find((x) => x.data).data,
          after = await row(r.id);
        assert.equal(after.version, r.version + 1);
        assert.equal(after.quantity, winner.quantity);
        assert.equal(after.status, winner.status);
        assert.equal(
          pair.find((x) => x.error).error.code,
          winner.status === "approved" ? "REQUEST_LOCKED" : "STALE_VERSION",
        );
      }
      const r = await fixture("in_review");
      assert.equal((await edit(r, 2)).status, 200);
      const late = await transition(r, approval);
      assert.equal(late.status, 409);
      assert.equal(late.error.code, "STALE_VERSION");
      assert.equal((await row(r.id)).status, "in_review");
    },
  );
}
