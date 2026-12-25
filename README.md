# Purchase Requests

Internal purchase requests from the first idea to the last delivered box. People ask for what they
need, the request collects signatures depending on its amount, the department's quarterly limit
shows what is spent, reserved and still available, a buyer turns the approved request into an
order, and deliveries are booked item by item until everything has arrived.

## Features

- Requests with item lines, supplier, justification and needed-by date; amounts are integer cents,
  numbers run per year (`PR-2026-0042`)
- Approval route by amount: department manager, then finance, then a director; approve, return for
  rework or reject, with a comment required for the last two
- Nobody signs their own request; a director stands in when the requester runs the department
- Returned requests are revised and submitted again as a new round, older rounds stay visible
- Quarterly limit per department with spent, reserved and available amounts; a request that does
  not fit needs all three signatures
- The request form previews the remaining limit and the signatures before anything is submitted
- Approvals inbox with the effect on the department limit and your latest decisions
- One order per approved request (`PO-2026-0027`) with an expected date, partial deliveries per
  item, overdue marks and a "close short" for goods that will never come
- Suppliers with contact, payment terms, order count and received value; inactive ones cannot be
  picked
- History of every request: submissions, decisions, orders, deliveries and comments
- Requests list with search, status, department, supplier and "only mine" filters kept in the URL
- Overview with the pipeline, department limits, open signatures, latest activity and a plain SVG
  chart of approved and received value for six months
- User switcher instead of a login: pick a person, the API applies that person's rights
- Seed data: a made-up furniture maker with 6 departments, 17 people, 12 suppliers, 42 requests and
  27 orders from July to 25 December 2026

## Screenshots

<img width="1440" alt="Overview with pipeline, department limits and monthly chart" src="docs/screenshots/overview.png" />

<img width="1440" alt="Request page with items, approval rounds and history" src="docs/screenshots/request.png" />

<img width="1440" alt="Approvals inbox with limit impact and latest decisions" src="docs/screenshots/approvals.png" />

<img width="1440" alt="Partly received order with the delivery form" src="docs/screenshots/order.png" />

## Stack

- npm workspaces monorepo, Biome for lint and format, TypeScript everywhere
- `apps/api`: NestJS 11, Prisma 6, PostgreSQL 17, Zod
- `apps/web`: React 19, Vite 7, Tailwind CSS 4, React Router 7, TanStack Query, lucide icons;
  charts are plain SVG
- `packages/shared`: approval routing, limit and order rules, money and quarter helpers and the Zod
  schemas used by both apps

## Setup

```bash
cp .env.example .env
docker compose up -d
npm install              # also builds packages/shared and generates the Prisma client
npm run db:migrate
npm run db:seed
npm run dev              # API on http://localhost:3000, web on http://localhost:5173
```

Production build: `npm run build`, then `npm run start -w @purchase-requests/api` and serve
`apps/web/dist` behind the same origin as `/api`.

## Environment

| Variable        | Default                                                                             | Description                                                                             |
| --------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `POSTGRES_PORT` | `5432`                                                                              | Host port published by docker compose                                                   |
| `DATABASE_URL`  | `postgresql://purchasing:purchasing@localhost:5432/purchase_requests?schema=public` | Prisma connection string                                                                |
| `API_PORT`      | `3000`                                                                              | NestJS API port                                                                         |
| `WEB_PORT`      | `5173`                                                                              | Vite dev server port                                                                    |
| `API_URL`       | `http://localhost:3000`                                                             | Where the Vite dev server proxies `/api`                                                |
| `APP_NOW`       | unset                                                                               | Start the API clock at this moment, e.g. `2026-12-25T14:00:00+02:00`, to match the seed |

A single `.env` at the repo root is read by the API, Prisma and Vite.

## How it works

**Approval route.** Set on submission from the total and the department limit:

| Request                       | Department manager | Finance | Director |
| ----------------------------- | ------------------ | ------- | -------- |
| Below €1,000                  | yes                |         |          |
| From €1,000                   | yes                | yes     |          |
| From €10,000                  | yes                | yes     | yes      |
| Over the limit, at any amount | yes                | yes     | yes      |

Stages sign in this order. Any person with the finance or director role can sign that stage, except
the requester. If the requester is the department manager, or the department has none, a director
signs the first stage. A director may then sign both the first and the last stage.

**Statuses.** Draft → in approval → approved → ordered → received. A request can also be returned
(editable again, the next submission starts a new round), rejected, cancelled by the requester
until it is ordered, or closed short. Drafts are visible only to their author.

**Limits.** A request counts against the quarter it was submitted in.

| Request                              | Spent                 | Reserved              |
| ------------------------------------ | --------------------- | --------------------- |
| In approval, approved, ordered       | value received so far | the rest of the total |
| Received, closed short               | value received        | nothing               |
| Draft, returned, rejected, cancelled | nothing               | nothing               |

Available is the limit minus spent and reserved. Submitting locks the department row, so two
requests cannot claim the same free amount. A quarter without a limit counts as zero. Changing a
limit does not touch the routes of requests already in approval.

**Orders and deliveries.** A buyer orders an approved request. Buyers and the requester book
deliveries, never more than what is still missing. The last piece moves the request to received.
Closing an order short writes off the rest and releases its reserved amount.

**Rights.** The web app sends the picked person's id in the `X-User-Id` header. This is a stand-in
for real authentication, not a protection.

| Action                                 | Who                      |
| -------------------------------------- | ------------------------ |
| Edit, submit, cancel a request         | its requester            |
| Sign a stage                           | see the approval route   |
| Place and close orders, edit suppliers | buyers                   |
| Book deliveries                        | buyers and the requester |
| Change limits                          | finance and directors    |

## API

All routes are prefixed with `/api`. Everything except `/health` and `/directory` needs the
`X-User-Id` header.

| Method | Path                     | Body / query                                                                                          |
| ------ | ------------------------ | ----------------------------------------------------------------------------------------------------- |
| GET    | `/health`                |                                                                                                       |
| GET    | `/directory`             | Today, current quarter, people and departments                                                        |
| GET    | `/overview`              |                                                                                                       |
| GET    | `/requests`              | `status, departmentId, supplierId, mine, q, page, pageSize`                                           |
| POST   | `/requests`              | `{ title, justification, supplierId, neededBy, items: [{ description, unit, quantity, unitPrice }] }` |
| GET    | `/requests/:id`          | Items, approval steps, history, order and what the current user can do                                |
| PUT    | `/requests/:id`          | Same body as POST                                                                                     |
| DELETE | `/requests/:id`          | Drafts only                                                                                           |
| POST   | `/requests/:id/submit`   |                                                                                                       |
| POST   | `/requests/:id/decision` | `{ decision: APPROVE \| RETURN \| REJECT, comment }`                                                  |
| POST   | `/requests/:id/cancel`   |                                                                                                       |
| POST   | `/requests/:id/comments` | `{ comment }`                                                                                         |
| POST   | `/requests/:id/order`    | `{ expectedDate }`                                                                                    |
| GET    | `/approvals`             | Requests waiting for the current user and their latest decisions                                      |
| GET    | `/orders`                | `status`                                                                                              |
| GET    | `/orders/:id`            |                                                                                                       |
| POST   | `/orders/:id/receipts`   | `{ note, lines: [{ itemId, quantity }] }`                                                             |
| POST   | `/orders/:id/close`      | `{ reason }`                                                                                          |
| GET    | `/limits`                | `quarter`, e.g. `2026-Q4`                                                                             |
| PUT    | `/limits/:departmentId`  | `{ quarter, amount }`                                                                                 |
| GET    | `/suppliers`             |                                                                                                       |
| POST   | `/suppliers`             | `{ name, category, contactName, email, paymentDays, active }`                                         |
| PUT    | `/suppliers/:id`         | Same body                                                                                             |

Errors: `400 validation_failed | needed_by_past | expected_date_past | unknown_supplier |
supplier_inactive | unknown_item | over_receipt`, `401 unknown_user`, `403 forbidden`,
`404 not_found`, `409 invalid_status | supplier_exists`.

## Project structure

```
apps/
  api/
    prisma/            schema, migration, seed
    src/
      requests/        drafts, submission, approval decisions, history
      orders/          orders, deliveries, short close
      limits/ suppliers/ overview/ directory/
      prisma/ common/ health/
  web/
    src/
      pages/           overview, requests, form, approvals, orders, limits, suppliers
      requests/        approval trail, decision form, route preview, history, order dialog
      charts/ components/ lib/
packages/
  shared/              routing, limit and order rules, money, quarters, statuses, schemas
```
