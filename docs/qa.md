# Procurement release check

**Ready for a local pilot using synthetic data.** Hold public rollout until the team has tested real provider behavior in staging, approved the single-organization access model and verified deployment controls.

## Reproduce the automated checks

Run `npm ci`, `npm run build` and `npm run lint` in both `frontend` and `backend`. Then run these commands from `backend`.

```sh
npm test -- --runInBand
npm run test:integration
```

The integration suite starts the actual Express app and a temporary MongoDB on loopback ports. The first run downloads a platform-specific MongoDB binary to the dependency cache. For an offline run, set `MONGOMS_SYSTEM_BINARY` to a compatible local `mongod` executable. The suite uses random test tokens and synthetic vendors. It replaces SMTP, IMAP and AI calls with controlled responses. It stops the temporary database after the run.

## Results

| Check | Result | Evidence |
| --- | --- | --- |
| Frontend and backend | Pass | Both production builds succeeded. Both lint checks passed without warnings. |
| Default Jest suites | 48 passed | Access control, vendor CRUD, search, RFP associations, comparison response, missing vendors and invalid AI output. Mixed or ambiguous prices block scoring and AI recommendations. |
| HTTP integration | 9 passed | Real database, application routes, authentication, replay handling, message matching, review, ranking, decision history and delivery reconciliation. Includes retry after timeouts and verified provider refusals. |
| Chrome with local API | Pass | Production client, Express and temporary MongoDB at 390 × 900 and 1340 × 900. No horizontal page overflow or uncaught errors on the paths below. |

### Integration acceptance criteria

- Anonymous reads return 401. Viewers cannot write or read the mailbox. Buyers cannot initiate mailbox polling, import mail or reconcile delivery.
- Two concurrent submissions and a replay produce exactly one SMTP call per selected vendor. Before the fix, the same scenario produced six calls for two vendors. A timeout stays pending, an explicit refusal fails, and neither triggers an automatic resend. Admin reconciliation requires the waiting period and evidence.
- Replaying inbox polling or uploading the same reply concurrently leaves one received record per message. Manual matching rejects a different sender. Matching alone makes no AI request.
- Buyer-initiated parsing creates pending bids. A pending bid has no price ranking and cannot be chosen. After confirmation, USD 100 ranks ahead of USD 120. A viewer cannot record a choice. The buyer's selection, company and reason persist.

### Browser acceptance steps

1. Try an invalid test token, then sign in as a buyer. Open **New RFP**, choose **Write manually**, save a draft, change its title and save again.
2. Create two synthetic vendors and confirmed bids through the local API. Open **View Proposals**. Record a decision and expand **Quote at decision time**. Confirm the source quote is visible.
3. Filter by one vendor and remove that vendor from comparison. Confirm the table retains only the other vendor.
4. Sign out and return as a viewer. Check that history and the updated title are visible and the decision, edit and create controls are absent. Reload and verify sign-in is required.

- A 100-recipient dispatch and identical replay perform one association batch each and 100 total simulated SMTP calls. Partial legacy inbox records with a confirmed invitation can be completed once. Revised bodies or attachment names without a message ID are retained.
- A stale draft or quote update, mismatched decision snapshot, wrong vendor field and changed preview fail without sending. Replaying a decision UUID creates one history entry. A recorded decision prevents deletion of its RFP.

## Local Mailpit and recovery

In a separate local run, the production client and Express used MongoDB and a loopback Mailpit SMTP server. Two personalized invitations and two replies remained unique across replays. A new request was created at 390px and completed through preview, SMTP, simulated reply, import, manual confirmation and comparison. The sandbox imports Mailpit text through the HTTP API. IMAP was covered separately with fixtures, including both fetch completion orders.

After a clean stop, a copy of the synthetic database opened in a separate MongoDB process. The first request, both bids, four message records, source links and dispatch index survived. This test does not cover production backup infrastructure.

## Remaining release checks

- Verify TLS, access-token rotation, backups and restore on the target deployment. The roles share one organization. Separate customer workspaces require isolation checks.
- Exercise SMTP acceptance, delivery evidence, reply ingestion and AI extraction with approved staging accounts. The automated suite does not measure live provider accuracy or delivery.
- Verify email authentication and retention rules for the chosen provider. A sender address match alone cannot prove authorship.
