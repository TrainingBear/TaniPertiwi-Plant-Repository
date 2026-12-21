# Plant editor decisions

| Decision | Reason and implementation |
|---|---|
| Integrate with the checkout’s P0–P5 server | The checkout at `d7466e5` already supports UUID detail, revision history, explicit operations, source coverage, private staging, and independent review. The browser requires advertised capabilities in `/api/session` and the server continues to enforce authorization. See `docs/contributions.md` for the contract. |
| Keep the private author workspace at `/me` | The checkout already shares its author and admin template. Keeping that route preserves contribution URLs, independently enforced permissions, and old attempt links. The catalog routes to the editor for resubmission. |
| Generate editing, labels, and comparison from one field registry | `plant-fields.js` and `plant-editor-state.js` normalize supported leaves and preserve unrendered data. Disputed EcoCrop definitions retain their exact keys and stored values and stay read-only. Backend validation governs the merged record. |
| Use tab-scoped recovery | `plant-drafts.js` scopes recovery to schema, account, target, contribution and attempt. `plant-recovery.js` compares the saved originals with the current head. Files stay outside storage and private staged media needs an explicit preview. |
| Keep preview and send separate | The preview can identify missing evidence. Final submission locks the body and idempotency key. A successful pending receipt clears the draft. Older clients without capabilities have read access only. |
| Preserve the exact published revision link | Review detail uses the immutable revision associated with the contribution. A later approval cannot silently change the link to the accepted revision. |
| Use the two browser suites for complementary checks | Chromium isolates UI behavior and failures with synthetic API fixtures. Firefox uses two synthetic principals and the application's real transactions in a disposable PostgreSQL 17 cluster. |
