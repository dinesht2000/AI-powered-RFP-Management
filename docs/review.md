# Procurement code review and fixes

The independent review of the 67-file working change against 48138cb on product/war-room returned **Not ready**. Eight review perspectives and a separate Claude review identified 13 P1 and 12 P2 findings retained after triage. The table records the subsequent fixes by original finding number. The independent reviewers have not reviewed the revised build again.

| Area | Findings | Changes after review |
| --- | --- | --- |
| Decision records | 1, 2, 16, 21 | Protect requests with decision history from deletion. Check the selected quote against stored terms. Reuse a unique request ID on retries. Disable awards to missing vendors. |
| Quote ownership | 4, 11, 13 | Restrict editable fields, derive reviewer identity and time on the server, check versions on write and require confirmation for older unverified submissions. |
| Buyer workflow | 23, 24 | Include pending reviews on Home. Lock controls during saves so edits cannot silently disappear. |
| Inbox recovery | 3, 14, 20, 25, 27 | Recover missing links by unique source email, distinguish revised replies without message IDs, flag existing bids before extraction, protect linked quotes and repair partial invitation matches. |
| Mail processing | 8, 19 | Wait for outstanding message parsing before finishing a fetch. Batch invitation lookups and acknowledge successful messages together. |
| Amounts and extraction | 6, 9, 15 | Accept matching currency codes and symbols, withhold rankings for ambiguous totals, omit null optional fields and test invalid model output before persistence. |
| Invitation safety | 7, 10, 12 | Give administrators an evidence-based recovery path for failed sends. Verify the preview against current recipients and surface association failures for repair on replay. |
| Dispatch consistency | 17, 22, 26 | Batch vendor links, reject stale draft edits and refresh delivery activity after send attempts without allowing older responses to overwrite it. |

Two further observations fell outside the actionable count. We also tightened the recipient field contract (5) and excluded rejected offers from ranking while preserving them for inspection (18).

See [QA results](qa.md) for post-fix checks and remaining release work. The local sandbox uses synthetic data. The prevalence of legacy records requiring confirmation or link repair is unknown.
