# WeChat Pay acceptance — 2026-12-10

## Scope

The owner authorises WeChat payment integration/testing after Stripe approval. Production purchases remain closed and the unpublished v6 copy changes are preserved. This checkpoint does not authorise a production deployment, a genuine charge, or access to live keys. Keep the separate Beta and its data intact.

## Confirmed provider settings

- The authenticated Stripe live configuration shows WeChat Pay enabled; Alipay remains pending approval.
- The separate Stripe test configuration shows both wallets enabled. This does not establish live Alipay availability.
- Successful-payment and refund receipt switches remain enabled after reload.
- Earlier authenticated account-status inspection shows the representative identity task completed, payments and payouts active. Bank details are not copied into this document.

## Source correction

`lib/payments/checkout.ts` now supplies `payment_method_options.wechat_pay.client = web`, as required by [Stripe's hosted Checkout guide](https://docs.stripe.com/payments/wechat-pay/accept-a-payment?payment-ui=checkout).

Keep dynamic payment methods controlled by the account configuration. Do not hardcode a promise that a wallet will appear for every browser/customer, and do not restrict the existing card flow. The charge remains a one-time CNY 399 / three-calendar-month pass with server-owned amount, authenticated order ownership and idempotency.

No new payment mode, database schema, question content or public sales promise is introduced.

## Local verification

- A disposable loopback PostgreSQL run applied all 24 migrations and reproduced the missing web-client parameter: one expected regression, 22 other Stripe cases passed. Its disposable database was removed.
- The correction passes TypeScript, changed-file ESLint and whitespace checks.
- All 17 focused payment HTTP, order-ownership and payment-status UI cases pass.
- All 24 extended Stripe/PostgreSQL cases pass after all 24 migrations on a fresh randomly allocated loopback port. They cover QR authorisation pending, processing without access, confirmed payment, duplicate success events, pending refunds without premature revocation and successful full refunds preserving other valid access. The disposable database is removed and the fixture server reports stopped. Together with the 17 HTTP/order/UI cases, 41 payment checks pass. A prior launcher exit that ran no tests is excluded from this evidence.

Provider responses in these local tests are fixtures; they are not actual Stripe charges or callbacks.

## Built website review

- The corrected source also passes a fresh isolated optimized production build: compilation, TypeScript, 40 static pages and successful final exit.
- The existing client-boundary audit checks 67 route entries with zero private client dependencies. All 156 browser chunks pass the 24 private-solution canaries and a separate check for private Stripe env/key patterns and removed review markers.
- Real local Chinese purchase and English login pages return HTTP 200; each page's 13 referenced resources succeed.
- Browser checks cover Chinese and English login/purchase at desktop 1440x900 and mobile 390x844 (eight views). All return 200 with no horizontal overflow, no page errors and no console errors. Purchase consent toggles work while the unavailable-purchase button stays disabled; the correct company disclosure remains visible.
- The actual built API rejects anonymous order creation with 401 and cross-origin order creation with 403; the unconfigured payment webhook remains unavailable with 503.
- Removed only the two own-build tsconfig includes, retaining the user's original formatting-only diff. Patch whitespace passes.
- Review preview: `http://127.0.0.1:3178/zh-CN/purchase` and `http://127.0.0.1:3178/en/login`. This local server uses an unreachable loopback database with AI, payments, email and scheduled jobs disabled. It cannot demonstrate real registration, a real Stripe payment or production readiness.

No commit, push or deployment is performed in this checkpoint. Existing v6 review changes remain intact. The remaining cloud/provider checks below are still required.

## Genuine existing-Beta provider acceptance — 2026-12-11

The owner's renewal restores production and Beta without an app release. A new isolated browser creates one synthetic `.invalid` account, auto-signs in and receives exactly 168 hours of trial access. No student account or real charge is involved.

Synthetic order `cmxiunbix000fo03fux86jj5l` is created through the actual CNY399 purchase UI after both unchecked consents are selected. The actual Stripe test Checkout offers WeChat, Alipay, card and Link. A canonical read before authorisation shows an open/unpaid session, zero grants, a `requires_action` intent and `wechat_pay_display_qr_code` action. Its hosted instructions frame displays a 140x140 QR code and the sandbox “simulate scan” control. Stripe's documented “Authorize Test Payment” then succeeds; Beta reports paid and membership expiry 2027-03-18 10:33:38.507 UTC through normal callbacks, without a manually requested reconciliation.

The existing hosted Checkout also reports effective `client=web`, so the earlier suggestion that a Beta deployment was required before any WeChat test was too strong. The local code now makes that option explicit as documented configuration; no actual provider failure from its absence has been demonstrated. The verified expiry outage was the hosting instance, not this option.

Canonical follow-up confirms the actual test charge method is `wechat_pay`, exactly one order grant exists, and the corresponding genuine signed checkout-completed receipt is persisted once. The paid synthetic account completes a TMUA algebra problem with an independently derived correct answer; native report `cmxiuxe98000xo03ftpa85yjv` loads at 390px with 1/1 / 100%, explanation and no horizontal overflow. No AI provider is used.

A sandbox-only, fixed-order/amount/method guarded idempotent request initiates a 39900-fen CNY refund for this test order. Stripe initially reports `pending`; during that phase Beta correctly retains the pass and records zero confirmed refund.

The provider later reports `succeeded`, but deployed Beta still records zero refunded amount and an unrevoked pass. A targeted diagnostic confirms one pending genuine `refund.updated` delivery, no corresponding receipt and three filtered reconciliation failures. The canonical Refund object uses a `pyr_` ID; its amount/currency/status and PI/order metadata are valid, but existing code accepts only `re_`. This is a demonstrated refund compatibility defect. The original local fixture used card-style IDs and did not cover it.

The WeChat lifecycle now uses the actual wallet prefix and a separate negative case preserves rejection of unknown prefixes. Failure-first testing reproduces one `Invalid canonical refund` failure with 24 other cases passing. The narrow local correction accepts canonical re_/pyr_ identifiers while retaining amount, currency, state and identity checks; all 25 real PostgreSQL cases then pass. Both disposable databases are removed and task-owned servers stopped. Earlier Windows Unicode initdb failures are excluded from evidence. TypeScript, changed-file lint, whitespace and all 17 focused HTTP/order/UI cases also pass: 42 financial checks total. A fresh final build is still running; no manual reconciliation or database edit is used to conceal the deployed failure.

## Owner-authorised Beta candidate — 2026-12-11

The owner explicitly authorises committing/pushing and deploying only Beta. The final refund-inclusive optimized build succeeds (40 static pages); 156 browser chunks pass configuration/marker checks and 24 private-answer canaries; 67 route entries have zero private client imports. All 42 focused financial checks pass. Actual release and genuine refund retry verification remain next. Production and formal payment configuration remain unchanged.

## Completed Beta release and refund acceptance — 2026-12-11

- Source [c31b3bb](https://github.com/bambi2008/alevel-apply-platform/commit/c31b3bb98bfdf09af3ab8b2066082562f8e8fd58) is pushed to the review branch. [GitHub check 48770351276](https://github.com/bambi2008/alevel-apply-platform/actions/runs/48770351276) passes verify and e2e, including immutable build, backup restore and rollback drill and all 18 browser cases.
- The server builds that exact commit, retaining its OCI revision label. Encrypted pre-release backup `20261211T110917Z` verifies file sizes and SHA-256 for both database and photos.
- Only Beta app and backup containers are recreated. Beta mounts and runtime configuration are unchanged except APP_RELEASE. Both databases and production app/backup/Caddy retain their container IDs; rollback image ecf3b08 remains available. Fresh public health returns Beta c31b3bb and production 4cbe1ce with database/storage ok. Production purchases stay closed and its Stripe key absent.
- Stripe test Dashboard manually redelivers the exact previously failing genuine `refund.updated` event twice; both delivery attempts show HTTP 200. This is official test redelivery, not a fabricated signature, a forced reconciliation or proof of automatic retry timing.
- Actual Beta records exactly one succeeded refund ledger item for 39900 CNY fen, one revoked order grant and one event receipt. The synthetic account returns to its original trial through December 18, 2026 at 10:33:38.507 UTC. The native practice report remains readable at 390px with its original score. The wallet-prefix failure is resolved in this Beta release.
- All 14 bilingual About/pricing/purchase/notice/privacy/terms/updates pages return 200, retain the company disclosure and omit the review markers; both About pages retain noindex. Eight About/purchase views at 390px and 1440px have no overflow or page errors. All 14 purchase-page resources succeed. The deployed Turbopack build has 66 browser chunks and passes all 24 private-answer canaries, separately from the 156-chunk local webpack review.
- Final read after both signed redeliveries still shows one refund, one revoked grant and one event receipt. All 66 deployed browser chunks have zero private Stripe configuration/key-pattern or review-marker failures. Protected production/database container IDs, closed production purchases, absent production Stripe key and retained rollback image are reconfirmed.

## Earlier checkpoint checklist (superseded by completed Beta release above)

1. Completed 2026-12-11: the alternate browser reaches the owner's authenticated Tencent console. The owner explicitly approves the WeChat login method; it is already authenticated before a new QR is needed. The instance had expired on December 5 and entered pending recycling. Following the owner's own CNY90/one-month renewal, it returns to running with expiry January 5, 2027 at 11:02:01. Production `4cbe1ce` and Beta `ecf3b08` both return fresh healthy database/storage checks. No agent payment or deployment occurs. The Windows helper still has its separate initialisation issue; it is no longer needed for this browser channel.
2. Completed 2026-12-11: a new marked read-only command inside the existing Beta container confirms test mode/origin guards, intended-account match, HK account country, the enabled exact Beta webhook at API version `2026-11-18.endive` and all ten required event types. Default test WeChat configuration reports available/on/effectively on. Only redacted flags and enums are read out, no secret values. Production remains unchanged and closed. The explicit commit/Beta-only deployment decision is pending.
3. When a source rollout is authorised, build/release the reviewed source while retaining its existing database/photo/backup bindings and rollback state. Production remains unchanged. The explicit release question is pending; existing Beta was sufficient for the provider test below.
4. Completed on existing Beta 2026-12-11: actual synthetic app order, hosted WeChat QR, documented sandbox authorisation and automatically recorded paid membership, as detailed above. This is not an actual phone-camera scan, a new-source deployment or a live payment.
5. Completed for the successful WeChat order: canonical method, paid order, exactly one grant, persisted genuine payment event, correct trial-plus-pass expiry and native paid-practice report are verified above. The local regression suite separately covers concurrent/duplicate events and unpaid/failure boundaries; no new live callback replay is claimed.
6. Not passed yet: provider completes the exact guarded test refund, but its genuine callback fails because the deployed validation rejects the legitimate `pyr_` identifier. Correct and verify the local implementation, then release only with permission and verify the genuine retry persists one refund ledger entry and revokes only that order's grant while preserving the trial. Existing local/earlier-card evidence does not replace this actual wallet acceptance.
7. Check real phone/iPad/browser behaviour before claiming a same-device app handoff. Stripe's `client=web` flow is the hosted QR flow; the code does not implement native SDK or mini-program payments.
8. Formal production keys/webhook, fresh account readiness, an explicitly authorised rollout and an owner-performed genuine purchase remain separate release gates.

References: [Checkout fulfilment](https://docs.stripe.com/checkout/fulfillment?ui=full-page), [WeChat Pay and asynchronous refunds](https://docs.stripe.com/payments/wechat-pay).

## Production live payments enabled — 2026-12-13

The owner's explicit final activation confirmation supersedes the earlier production-closed checkpoints. Production now runs the verified c31b3bb image with open registration and PAYMENTS_ENABLED=true in live mode. The protected production runtime contains the restricted live key and exact production webhook signing secret; live account, charges/payouts and all ten webhook event types pass canonical readiness checks. Only production app/backup are recreated after a fresh encrypted backup; storage, databases, Caddy and all Beta containers are retained. Public production and Beta health pass.

A separate live preflight Checkout offered card/alipay/wechat_pay/link at CNY399, with WeChat web client configured; it was immediately expired and remains unpaid. No actual live charge or live paid membership has been verified. The owner must complete the real purchase personally before signed paid-order fulfilment, unique membership grant and receipt delivery can be recorded as accepted. AI remains disabled. The bilingual purchase pages expose the correct price/term and two initially unchecked consents, with no overflow at 390/1440px.
