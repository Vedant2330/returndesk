import assert from "node:assert/strict";
import { Client } from "pg";

export function localDatabase() {
  for (const value of [
    process.env.DATABASE_URL,
    process.env.DIRECT_DATABASE_URL,
  ]) {
    const url = new URL(value);
    assert(
      ["postgresql:", "postgres:"].includes(url.protocol) &&
        ["127.0.0.1", "localhost"].includes(url.hostname) &&
        url.pathname === "/returndesk_test" &&
        !url.search &&
        !url.hash,
      "Use a local returndesk_test database without URL options",
    );
  }
  assert.equal(process.env.TEST_BASE_URL, "http://127.0.0.1:3100");
  return new Client({ connectionString: process.env.DIRECT_DATABASE_URL });
}

export async function checkSeed(db) {
  const { rows } = await db.query(
    "SELECT * FROM requests WHERE removed_at IS NULL ORDER BY id",
  );
  assert.equal(rows.length, 40);
  assert.equal(new Set(rows.map((r) => r.status + r.reason)).size, 25);
  assert.deepEqual(
    rows
      .filter((r) => r.refund_paise)
      .map((r) => +r.refund_paise)
      .sort((a, b) => a - b),
    [39900, 65000, 89999, 124950, 159900],
  );
  for (const r of rows) assert.equal(r.reference, "RD-" + r.id);
  assert.equal((await db.query("SELECT * FROM notes")).rowCount, 29);
  const id = rows[0].id;
  await db.query("BEGIN");
  try {
    const failures = [
      ...[
        "status='approved'",
        "status='completed'",
        "status='approved',resolution='refund'",
        "status='completed',resolution='refund',refund_paise=0",
        "status='approved',resolution='replacement',refund_paise=1",
        "refund_paise=2",
        "removed_at=now()",
        "order_number='lower'",
        "sku='bad key'",
      ].map((set) => [
        "UPDATE requests SET " + set + " WHERE id=" + id,
        "23514",
      ]),
      ["INSERT INTO notes(request_id,body) VALUES(-1,'Missing')", "23503"],
      [
        "UPDATE requests SET order_number='OR-4812',sku='MUG-SGE' WHERE id=" +
          rows[1].id,
        "23505",
      ],
    ];
    for (const [sql, code] of failures) {
      await db.query("SAVEPOINT probe");
      await assert.rejects(db.query(sql), { code });
      await db.query("ROLLBACK TO probe");
    }
  } finally {
    await db.query("ROLLBACK");
  }
}
