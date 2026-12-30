# ReturnDesk

[Live demo](https://returndesk-chi.vercel.app) · [GitHub](https://github.com/Vedant2330/returndesk/tree/release/smart-intake) · [Setup](#setup) · [Design decisions](#design-decisions) · [Checks](#checks)

ReturnDesk lets a support agent find an order, review a return, record a resolution and keep a permanent note history. The demo is shared and writable. Use fictional data only. The hosted version may differ from this checkout.

**Try it locally.** Filter by **In Review** and open any available request. If none remain, open an Open request and choose **Start review**. Read the details and any notes. Choose **Approve → Refund**, try `0`, then enter `749.50`. After approval, the details lock and notes stay available. **Complete** records fulfilment and retains the decision.

## Smart Intake

On **New request**, open **Scan invoice → Try sample invoice**. Compare the six suggestions with the image. The order is `WEB-7526`, while `5846` is the invoice number. Check the SKU and quantity, edit or uncheck suggestions, then choose **Apply to form**. Choose a reason yourself. Only **Create request** saves anything. To repeat a save, enter a fresh fictional order number. A live duplicate returns 409 and leaves the draft and order-search link available.

- **Choose image** accepts one fictional PNG or JPEG up to 5 MiB and 12 megapixels. The sample and uploads use the same browser worker. The image and raw text stay in the browser. Anyone with access to the shared demo can read saved fields.
- The [parser](src/domain/invoice.ts) expects clear English labels and one item group at a time. Choose one product on a multi-item invoice. Enter missing details manually if grouping fails. A low page confidence score (below 80) leaves suggestions unchecked. Even high-confidence OCR can misread letters and digits.
- Manual edits, including cleared fields, take priority unless you select **Replace mine**. Cancel discards the scan. If loading or recognition fails or exceeds 45 seconds, retry or use the form directly.
- Use a modern browser with WebAssembly, nested web workers and `createImageBitmap`. The npm dev and build hooks [copy the worker, notices, WASM builds and English model](scripts/ocr-assets.mjs) into the generated `public/ocr/7.0.0` directory. The browser loads Tesseract.js 7.0.0 and the matching core on demand from the app origin. English LSTM uses `@tesseract.js-data/eng` 1.0.0 (`4.0.0_best_int`) with single-block segmentation. No OCR account or API key is needed.

## Setup

Use Node.js 24 with npm and an empty PostgreSQL 17 database. Run these commands from the repository root. Clear any exported `DATABASE_URL`, `DIRECT_DATABASE_URL` and `TEST_BASE_URL` first so they cannot override the files below.

```sh
npm ci
cp .env.example .env.local
```

Create a database using your PostgreSQL client, for example `createdb returndesk` with a role allowed to create databases. Set the following values in `.env.local`. Replace the example credentials and port with your own.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Server connection, e.g. `postgresql://USER:PASSWORD@127.0.0.1:5432/returndesk` |
| `DIRECT_DATABASE_URL` | Owner connection to the same database for migrations and seed. Both URLs can be identical locally. |
| `TEST_BASE_URL` | Used only in `.env.test` for the isolated checks below. |

```sh
npm run db:migrate
npm run db:seed
npm run build
npm start
```

Open [localhost:3000](http://localhost:3000). For development, use `npm run dev` in place of build and start. A fresh seed gives 40 visible requests across all 25 status/reason combinations and 29 notes.

The [migration runner](scripts/db.mjs) records applied files. Seeding is optional on an existing installation. A recorded seed is skipped, and the script refuses to seed a populated requests table without the seed marker.

## Design decisions

| Choice | Why | Alternative considered |
| --- | --- | --- |
| Next.js App Router and Node Route Handlers | One deployment serves the React desk and its same-origin API. | A separate Express service would add a second deployment for one client. |
| Parameterized SQL with pg | The lock, transaction boundaries and pagination are visible in the queries. | An ORM would reduce mapping code but still need database-specific rules for the partial index. |
| Request snapshots and a separate notes table | A correction affects only one return. Each note points to its request through a foreign key. | Shared customer and order tables would require a trusted catalogue and a policy for historical changes. |
| Partial unique index on order and SKU | PostgreSQL arbitrates competing inserts and edits, including two creates for a new item. | An application lookup can let both writers see an empty result. A full unique constraint would also block valid later returns. |
| Row lock plus a version check | A lock serializes writes. The browser sends `expectedVersion` on edits and transitions to catch changes made since the agent read the form. | A row lock alone cannot detect a stale form. |
| One approval command and integer paise | Status and resolution commit together. Decimal text converts exactly into paise, and explicit SQL null checks reject missing amounts. | Separate writes could leave a decision incomplete. Floating-point amounts introduce rounding risk. |
| Server-side filtering and offset pages | Count and page share a repeatable-read snapshot. An ID tie-breaker makes equal timestamps deterministic. | Cursor pagination scales better for deep pages but complicates numbered navigation. |

The [shared policy](src/domain/policy.ts) drives the available controls. The [service](src/server/requests.ts) checks the locked row again before writing. Notes are append-only at every visible stage and leave the request version unchanged.

| Status | Next status | Edit details | Remove |
| --- | --- | --- | --- |
| Open | In Review | Yes | Yes |
| In Review | Approved or Rejected | Yes | No |
| Approved | Completed | No | No |
| Rejected | Final | No | Yes |
| Completed | Final | No | No |

## Assumptions

- **Removal keeps the status.** Open, In Review and Approved block duplicate requests. Removing an Open request hides the record and notes but keeps the item reserved. Review and reject a request before removing it if another return should be allowed. Rejected and Completed release the key.
- **One store, one item key.** Order number and SKU identify an item across customers. Both are trimmed and uppercased. Variants need distinct SKUs. Repeated lines with the same SKU on one order count as one item.
- **Decision locks.** Approval or rejection freezes all seven intake fields. Only Refund takes a positive amount in INR, with at most two decimals. There is no order total available to cap it.
- **Time and ordering.** The API returns UTC timestamps. The desk displays IST and orders notes oldest first, with ID breaking ties.

## API

Use JSON under `/api/requests`. The [schemas](src/domain/schemas.ts) list field limits and allowed values. Successful responses contain `data`, plus `meta` for the list. DELETE returns an empty 204.

| Method and path | Purpose |
| --- | --- |
| GET collection | Search name, email, order or reference with `q`. Combine `status`, `reason`, `sort`, `dir`, `page` and `pageSize`. |
| POST collection | Create an Open request and receive a generated reference and Location header. |
| GET `/{id}` | Read the request and all notes by numeric ID. |
| PATCH `/{id}` | Correct one or more intake fields, optionally with `expectedVersion`. |
| POST `/{id}/transitions` | Supply `to` and optionally `expectedVersion`. Approval requires `resolution` of `refund`, `replacement` or `store_credit`. Only a refund requires and accepts an amount. |
| POST `/{id}/notes` | Append `{"body":"Customer confirmed receipt."}` with 1–2,000 characters after trimming. |
| DELETE `/{id}` | Remove a visible Open or Rejected request. Send no body. |

Send `refundAmount` as a JSON number (`749.5`) or a decimal string (`"749.50"`) from ₹0.01 through ₹99,999,999.99 with at most two decimal places. Responses use a two-decimal string for refunds. Sending `null` on a transition is equivalent to omitting the amount, so a Refund approval still rejects it with 422.

[Search](src/server/queries.ts) is literal and case-insensitive. Sort by `createdAt`, `reference` or `customerName` in `asc` or `desc` order. Page sizes are 10, 20 and 50. The default is page 1, newest first, 10 results.

On a fresh seed the first call returns two rows. The second creates a request. Repeat it to see a 409 duplicate refusal.

```sh
curl -i 'http://localhost:3000/api/requests?status=open&page=2'
curl -i 'http://localhost:3000/api/requests' \
  -H 'Content-Type: application/json' \
  -d '{"customerName":"Asha Rao","customerEmail":"asha.rao@example.com","orderNumber":"or-8207","sku":"tee-nvy-m","itemName":"Navy crew tee","quantity":1,"reason":"size_issue"}'
```

Refusals use `error.code`, `error.message` and optional field errors. A removed request returns 404 `NOT_FOUND`, a live duplicate returns 409 `DUPLICATE_LIVE_ITEM`, and invalid fields return 422 `VALIDATION_ERROR`.

The form and API share validation messages. Missing, null or whitespace-only required fields get a specific message such as `Customer name is required.` in `error.fields.customerName[0]`. PATCH validates only the supplied fields.

## Checks

Run `npm run lint`, `npm run typecheck` and `npm test` for static checks and unit tests.

**HTTP and database tests add records.** Use a separate checkout with no `.env.local` and a fresh, empty local database named `returndesk_test` for each full run. Never use a shared database.

```sh
npm ci
cp .env.example .env.test
# Set both URLs to the local returndesk_test database with no URL options.
# Keep TEST_BASE_URL=http://127.0.0.1:3100.
node --env-file=.env.test scripts/db.mjs migrate
node --env-file=.env.test scripts/db.mjs seed
npm run build
npm run start:test
```

In a second terminal in the same checkout, run `npm run test:api`. The suite checks the local destination and reads a database marker through the API before issuing HTTP writes.

**Local verification, 31 December 2026 (IST).** On Node 24.24.0 and a fresh PostgreSQL 17.12 database, lint, type checking, the production build, 39 unit tests and 36 HTTP/database tests passed from a clean clone. Checks covered all 25 transitions, numeric and string refunds, null amounts, required fields and exact paise storage. Creating another request after Open removal returned 409. Two competing creates for a new item produced one 201 and one 409. A completed refund and note survived an application restart.

In Chrome, the sample and two other synthetic PNGs produced the expected six fields or item choices. A separate synthetic JPEG with different values also worked. Browser checks covered 375px, 768px and 1280px, keyboard controls, draft conflicts, duplicate recovery, invalid files, cancellation, worker failure, timeout and manual creation. A cold scan fetched only same-origin assets. No image or OCR text appeared in outgoing requests. These checks cover the local production build.

## Not done

- Run the checks locally. This branch has no hosted CI workflow.
- The shared demo has no sign-in, order integration or payment processing. Visitors can change the synthetic records.
- OCR is optional and unverified on physical phones, other browsers, handwriting and arbitrary invoice layouts. The browser checks are separate from the npm suites. A lost write response requires checking the latest record before retrying. Separate page requests can shift when new returns arrive.

## Time spent

Approximately 0.8 hours of measured Codex session time for the original implementation, revisions and Smart Intake before release checks. This excludes personal planning, review and testing time.

**AI use.** Codex generated the application, tests and documentation, ran the checks and assisted with the original deployment using owner-authorized access. Codex also implemented and tested Smart Intake locally.
