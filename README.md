# ReturnDesk

[Open the live returns desk](https://returndesk-chi.vercel.app) · [Browse the source](https://github.com/Vedant2330/returndesk)

A support agent can find an order, correct a return, decide how to resolve it and leave a permanent note. This is a **shared, writable demo**. Use fictional data only. Anyone with the link can change it. Completing a request records fulfilment and never transfers money.

## Try it

Enter `OR-4812` in Search and press Enter, or [open those results](https://returndesk-chi.vercel.app/?q=OR-4812). The original fixture has a coaster set and two mug returns. The previous mug replacement is complete. The newer mug arrived chipped.

1. Open the In Review mug, read the notes and choose **Approve → Refund**. Try `0`, then `749.50`. The first value should leave the decision open for correction.
2. Confirm the amount. Check the locked details and add a note. Use **Complete** only after fulfilment. The refund stays on the closed request.
3. **Back to requests** restores the search. If another reviewer already worked this example, create a request with a fresh order and SKU, then start review.

## Run locally

Use Git, Node.js **24.x** with npm and an empty **PostgreSQL 17** database. Local verification used Node 24.24.0, npm 11.21.3 and PostgreSQL 17.12. npm may warn about ESLint 9 being deprecated. It is pinned to the major accepted by the React, import and accessibility plugins in this setup. The lockfile pins Next.js 16.5.3, React 19.3.1, Tailwind 4, TypeScript, Zod and pg.

```sh
git clone https://github.com/Vedant2330/returndesk.git
cd returndesk
node -v
npm ci
cp .env.example .env.local
```

Create an empty database with a role that owns it. For example, run `createdb returndesk` with a configured local Postgres client and creation privileges, or create it with your provider. Set both URLs in `.env.local`. Use your own user, URL-encoded password, port and database. Clear any previously exported variables of the same names first. Never commit credentials.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Server connection. A local example is `postgresql://USER:PASSWORD@127.0.0.1:5432/returndesk`. Use a pooled TLS connection on Neon. |
| `DIRECT_DATABASE_URL` | Owner connection for migration, seed and test assertions. Use the same URL locally or a direct TLS URL for the same hosted database. |
| `TEST_BASE_URL` | Only for the separate integration run below. |

```sh
npm run db:migrate
npm run db:seed
npm run db:seed
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

Open [localhost:3000](http://localhost:3000). The fresh desk has 40 requests, 10 on the first page. Use `npm run dev` for development instead of the last two commands. Migrations and seed are explicit operations. Builds never provision or populate a database.

The script serializes migrations, records applied files and commits the fixture and its marker in one transaction. The second seed skips existing work, including subsequent reviewer changes. Without a marker it refuses a nonempty requests table. For a new demo use a new database. The fixture has 12 Open, 10 In Review, 6 Approved, 5 Rejected and 7 Completed, all 25 status/reason combinations, five refunds and 29 notes.

## How the desk works

The App Router serves the shell. React reads and writes through same-origin Node Route Handlers. The queue submits search explicitly, keeps filters in the URL and cancels superseded reads. Each detail view puts facts alongside the next legal actions and shows notes oldest first. Narrow screens place the actions between the facts and notes.

A single deployment keeps the browser and API together. Raw parameterized SQL makes the lock, partial index and bounded list easy to inspect. An independent API deployment would make more sense with multiple client products. The main boundaries are [input schemas](src/domain/schemas.ts), [policy](src/domain/policy.ts), [HTTP handling](src/server/http.ts), [command service](src/server/requests.ts), [read queries](src/server/queries.ts) and [schema](db/migrations/001_init.sql).

| Current status | Next status | Correct intake | Remove | Add note |
| --- | --- | --- | --- | --- |
| Open | In Review | Yes | Yes | Yes |
| In Review | Approved or Rejected | Yes | No | Yes |
| Approved | Completed | No | No | Yes |
| Rejected | Final | No | Yes | Yes |
| Completed | Final | No | No | Yes |

- A request snapshots customer and item details. There is no order catalogue or customer account. An identity generates the unique reference, such as `RD-100001`. Gaps are normal. Notes reference the parent with a restrictive foreign key.
- A single store identifies an item by order number and SKU. Distinct variants need distinct SKUs. Repeated lines of one SKU count as one item. Identifiers are trimmed and uppercased, start with an ASCII letter or digit and allow hyphens and underscores. Changing contact, quantity or reason cannot bypass the partial unique index.
- Open, In Review and Approved occupy a live slot. Rejected and Completed release it. **Removing an Open request hides it permanently but still blocks its key**, because removal is not a decision. For a legitimate rejection, review and reject before removal. A removed parent and its notes stay stored but become inaccessible via the API.
- Create uses one insert. Other writes lock the visible parent with `FOR UPDATE` on one client, check current legality, then compare optional `expectedVersion` for corrections and transitions. The browser sends it on both. Without it the latest permitted state applies. A note never changes the parent version. Decisions freeze all seven intake fields. The API only inserts notes. A privileged SQL owner can bypass application policy.
- Approval stores the resolution atomically. Refund requires positive INR text with up to eight whole digits and two decimals. Digits convert to integer paise without floating-point rounding. Explicit SQL NULL checks prevent incomplete decisions. Only Refund accepts an amount. Completion retains the decision.
- Search is literal, case-insensitive and covers name, email, order and reference. Count and page use one repeatable-read snapshot, matching predicates, a fixed sort map, an ID tie-breaker and SQL LIMIT/OFFSET. Detail and ordered notes share another snapshot. Timestamps travel in UTC and display in IST.

## JSON API

All paths below are relative to `/api/requests`. Use numeric IDs, JSON bodies with `Content-Type: application/json` and no extra fields. Success returns `{data}`, plus `meta` for the list, except empty DELETE success.

| Method and path | Input and result |
| --- | --- |
| GET collection | Optional list parameters. Returns a page and `{page,pageSize,total,totalPages}`. |
| POST collection | Seven intake fields. Returns 201, Location and the generated Open request. |
| GET `/{id}` | Visible request and every note ordered by creation time and ID. |
| PATCH `/{id}` | Nonempty subset of intake, optionally `expectedVersion`. |
| POST `/{id}/transitions` | `to` and optional `expectedVersion`. For `approved`, supply `resolution` of `refund`, `replacement` or `store_credit`. Only refund includes `refundAmount`, e.g. `"749.50"`. |
| POST `/{id}/notes` | `{"body":"Customer confirmed receipt."}`, 1–2,000 characters after trimming. Returns 201. |
| DELETE `/{id}` | Empty body. Returns 204. |

List parameters are `q` (up to 100 characters), `status` (open, in_review, approved, rejected, completed), `reason` (damaged, wrong_item, size_issue, not_as_described, changed_mind), `sort` (createdAt, reference, customerName), `dir` (asc, desc), `page` (1–100000) and `pageSize` (10, 20, 50). Defaults are unfiltered, newest first, page 1 and 10 rows. Bodies are limited to 32 KiB and queries to 2 KiB.

On a fresh seed the first example returns two rows. The second creates a request once. Repeating it while live produces a duplicate refusal.

```sh
curl -i 'http://localhost:3000/api/requests?status=open&page=2'
curl -i 'http://localhost:3000/api/requests' \
  -H 'Content-Type: application/json' \
  -d '{"customerName":"Asha Rao","customerEmail":"asha.rao@example.com","orderNumber":"or-8207","sku":"tee-nvy-m","itemName":"Navy crew tee","quantity":1,"reason":"size_issue"}'
```

Application refusals use a non-success HTTP status and one envelope. For example, a missing or removed ID returns 404 with `{"error":{"code":"NOT_FOUND","message":"This request is no longer available."}}`. A valid but illegal move returns 409 `INVALID_TRANSITION`. A duplicate returns 409 `DUPLICATE_LIVE_ITEM`. Invalid fields return 422 `VALIDATION_ERROR` with a field-to-message-array map when applicable. Malformed JSON, ID or query returns 400. Unsupported methods return 405 with Allow. Size, media and database failures return 413, 415 and 503 respectively. Failures before a handler runs can use the host's own response format.

## Integration checks

Use **a second clone and a fresh disposable local database named `returndesk_test`**. These tests add records. Never point them at the shared demo. Clear exported DB variables, keep `.env.local` out of this clone, and set both URLs in `.env.test` to that local database with no URL options. Leave `TEST_BASE_URL=http://127.0.0.1:3100`.

```sh
git clone https://github.com/Vedant2330/returndesk.git returndesk-check
cd returndesk-check
npm ci
cp .env.example .env.test
# Edit .env.test as described above before continuing.
node --env-file=.env.test scripts/db.mjs migrate
node --env-file=.env.test scripts/db.mjs seed
npm run build
npm run start:test
```

In another terminal in that clone run `npm run test:api`. Both hosts must be loopback. The suite checks the fixture, reads a unique marker through HTTP, and verifies a new API row through a separate database client. Start with a fresh test database for each complete run.

## Verification and limits

- Local checks on 30 December 2026 covered lint, strict types, production build, 26 unit tests and 35 HTTP/database tests. These include all 25 transitions, duplicate updates, refund boundaries, visibility, note retention and competing decisions. A held PostgreSQL insert proves a second writer waits and handles both commit and rollback.
- Chrome checks covered 375, 768 and 1280 px, retained drafts, two-tab changes, focus return, submit-only search, delayed responses, failed reads and an unconfirmed note save. Browser checks ran separately from the repository test scripts.
- Two fresh public clones passed setup, the documented curl examples and the isolated suite. A new note survived a Next restart and a repeat seed. Both Chrome and a direct SQL lookup confirmed it.
- Signed-out tests on the live site exercised creation, correction, review, rejection, notes, removal and refund completion. An initial fast edit exposed a focus race. After the fix, 15 rapid local edits and the live correction passed. Two removed test requests retain their notes. [RD-100043](https://returndesk-chi.vercel.app/requests/100043) is the extra completed smoke test, with 74,950 paise stored. That left 41 visible records at verification. Fresh local seeds still contain 40.
- The live deployment uses Vercel and Neon PostgreSQL 17 in Singapore. The runtime role can read and insert requests and notes, and update requests. Owner credentials are used separately for setup.
- This synthetic demo has no authentication, real order verification or payment processing. Visitors can change the examples. A lost write response requires checking the latest data before retrying. Offset pages can shift between requests and substring search scans. A sleeping database may delay the first read.
- Before real store use I would add agent access control, rate limits, an audit trail and a recovery policy for hidden Open items. I would also automate the browser checks in CI.
- Roughly 0.4 hours of elapsed implementation and verification time, excluding prior planning. Codex generated the application, tests and documentation and ran the checks with owner-authorized account access.
