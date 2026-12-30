import test from "node:test";
import assert from "node:assert/strict";
import { policy, statuses } from "../src/domain/policy.ts";
for (const from of statuses)
  for (const to of statuses)
    test(from + " → " + to, () => {
      assert.equal(
        policy[from].targets.includes(to),
        [
          "open:in_review",
          "in_review:approved",
          "in_review:rejected",
          "approved:completed",
        ].includes(from + ":" + to),
      );
      assert.equal(policy[from].edit, ["open", "in_review"].includes(from));
      assert.equal(policy[from].remove, ["open", "rejected"].includes(from));
    });
