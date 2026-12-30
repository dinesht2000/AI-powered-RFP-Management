# RFP architecture and operating boundaries

## Deployment and access

One organization owns a private React and Express deployment, a dedicated MongoDB database, separate credentials and a mailbox. Never share databases or access-token configurations across organizations. The internal Founder’s Office runs separately from the customer API.

Run `npm ci` and `npm run build` in each package. The server entry point is `backend/dist/src/server.js`. In backend, copy `.env.example` to `.env`, configure `MONGODB_URI`, and set `FRONTEND_URL` to the exact browser origin without a trailing slash. Use HTTPS outside loopback. Terminate TLS at a trusted proxy, restrict API network access, and redact Authorization headers in infrastructure logs.

Generate each credential privately with `npm run access-token -- alex admin` in backend. Save the random token once in a password manager. Paste only the JSON object into the array in `RFP_USERS_JSON`. Add users as separate comma-delimited objects. Restart after changing access or revoking a token. The server expects HTTP Basic with the username and token on each API request. Only the SHA-256 digest of the random token is configured. Do not substitute human passwords. Missing or malformed configuration disables API access. Health remains public.

| Role | Permissions |
| --- | --- |
| viewer | Read RFPs, proposals, comparison, decisions, vendors and delivery summaries |
| buyer | Viewer access plus purchasing writes, inbox review, parsing and AI recommendations |
| admin | Buyer access plus mailbox polling, upload, relay and delivery reconciliation |

## Outbound delivery

Both send routes use a single SMTP path. A unique sparse MongoDB index on `EmailLog.dedupe_key` protects concurrent requests. The server waits for index creation before listening. Existing logs have no keys, so review earlier sends before replaying legacy requests.

- The API validates up to 100 distinct active vendors and sends in batches of four per request. A pending row is inserted before each SMTP call. A repeat of the same RFP, vendor, recipient and content returns the existing outcome. Changed content can trigger a new send.
- SMTP acceptance is recorded as `sent`. It does not prove inbox delivery. Confirmed rejection is `failed`. Lost acknowledgements remain `pending`, displayed as `queued`. No background worker retries them. If a request stops partway, replay the unchanged request to cover unclaimed recipients.
- Inspect `GET /api/vendors/email-logs` for per-recipient IDs. Match the message ID against provider events before resolving uncertainty. After ten minutes an admin can POST `{"status":"sent","evidence":"provider event reference"}` to `/api/emails/dispatch/:id/reconcile`. Use `failed` only when the provider confirms non-acceptance. A recorded rejection can also be released with the same evidence immediately. This releases the key for a deliberate retry. Leave unverifiable cases pending.
- A successful invitation associates its vendor and moves a draft to sent. These writes follow SMTP and can be recovered by replaying the same request. They do not form one transaction with the provider.

## Inbound review

Use a dedicated mailbox. Admins can POST `/api/emails/check`, `/upload` or `/webhook` under the emails API. The webhook is an authenticated internal relay. No public provider-signature adapter is configured. Require provider verification upstream. Sender text alone cannot prove identity.

Inbound logs deduplicate by sender and message ID, falling back to subject and raw content when the ID is absent. A uniquely identified open RFP and invited sender can be linked automatically. A buyer can resolve an unmatched item using `POST /api/emails/received/:id/match` with `rfp_id` and `vendor_id`. Verify the message first. A separate `POST /api/proposals/parse/email/:emailLogId` with the same IDs requests AI extraction into a pending proposal. Include `manual: true` to review plain text without AI. Pending proposals store the source message ID so a retry can restore a missing inbox link. Stored attachment metadata does not supply the attachment bytes for parsing. Review source text, attachments, amount, currency and terms before confirming a proposal.

## Verification and release

Run `npm test -- --runInBand` and `npm run test:integration` in backend. Integration tests use isolated MongoDB and substitute SMTP, IMAP and AI responses. Before a pilot, test actual provider compatibility and message reconciliation with sandbox accounts. Verify backups and access revocation. A shared multi-organization deployment, independently scheduled queue workers and provider-specific webhook validation remain outside this release.


## Data safety and release recovery

The app creates sparse unique indexes for dispatch keys, source email IDs and decision request IDs. Older records do not require synthetic keys. Back up the target database before enabling the build. Verify index creation and sign-in on an isolated copy first. A missing reviewer or timestamp on a legacy quote blocks ranking until a buyer reviews it. Decisions retain the source quote and reason. The API blocks deletion of an RFP with decision history.

For rollback, stop writes and mail processing. Reconcile outstanding deliveries with the provider and preserve the new delivery ledger. Restore only into an isolated database, check document counts, references and unique indexes, and compare the ledger before enabling sends again. Never expose the original unauthenticated server as a rollback target.
