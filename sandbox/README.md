# Local Mailpit demo

Use synthetic data only. Start Docker and use a current Node.js LTS release. From the repository root run

```sh
(cd backend && npm ci && npm run build)
(cd frontend && npm ci && npm run build)
docker compose -f sandbox/compose.yaml up -d --wait
node sandbox/office.mjs
```

Keep that terminal open. The first start may download MongoDB. Wait for the local URL, then run `node sandbox/mail-test.mjs` in a second terminal. This creates two sample vendors, sends two invitations, simulates replies and checks replay behavior. Use a fresh sandbox for the first run and leave sample records unchanged for repeated runs.

Open [RFP Manager](http://127.0.0.1:4380) and sign in as **founder** using the token from `cat sandbox/.data/local-token`. Keep the token private. Open [Mailpit](http://127.0.0.1:8025) to inspect the four messages. The inbox has no password. The app and Mailpit bind to loopback. Mailpit captures SMTP on port 1025 with no outbound relay.

1. Choose **Inbox → Check mailbox**. Open each reply, verify sender and invitation, then choose **Review manually** and **Confirm quote for comparison**. The sandbox imports the latest 100 matching text messages to buyer@rfp.test via the Mailpit HTTP API.
2. Open **Studio office chairs → View Proposals**. Compare both quotes and inspect source text. Recording a decision adds a permanent entry without sending email.
3. For a new request, choose **New RFP**, save a draft and prepare invitations. Keep the RFP number in the subject. After sending, open **Recent invitation activity → Simulate local reply** for each vendor. Include a single total such as `Total Price: USD 1200.00`. Choose **Send to Mailpit** and repeat the inbox steps.

Stop the app with Control-C and run `docker compose -f sandbox/compose.yaml stop`. The database and token persist in the ignored sandbox/.data directory. Mail persists in the Compose volume. Keep these local.
