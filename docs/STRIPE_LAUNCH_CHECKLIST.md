# Stripe launch acceptance

Owner authorizes implementation on 2026-11-30 after registering the Stripe account. Work branch `codex/stripe-launch`, base `b9222ed`. This supersedes V5's earlier prohibition on adding a payment channel. The deployed public version remains `4cbe1ce` until a verified rollout.

## Implemented locally

- Hosted Checkout for the existing CNY 399 / 3-calendar-month one-time pass. No subscription, saved card or automatic debit.
- Authenticated, same-origin, throttled creation. Server snapshots price/term/consent; user ID and amounts are not accepted from the browser. Account identity is checked against Stripe.
- Current purchase agreement and separate payment-data consent, both initially unchecked. Only a whitelisted HTTPS Stripe Checkout URL is used.
- Signature-checked raw-body webhooks, environment/account checks, fresh canonical Session/PaymentIntent reads, exact amount/currency/metadata validation and transaction-locked, idempotent entitlement grants.
- Successful refunds only: pending/failed refunds do not revoke access. Full refunds or unresolved disputes suspend that order's interval. Other valid trial/paid intervals remain. Original renewal dates are retained rather than bridging refunded gaps; partial refunds and orphan payments are marked for support.
- Owner-only status/reconciliation, bilingual order/purchase/privacy pages, financial admin refund/dispute visibility and CSV export. Account data export includes payment consent and grants; financial records survive account unlinking.
- Runtime configuration is fail-closed. Test-card checkout cannot grant access in the public production database. Existing callbacks continue reconciliation if new purchases are disabled.

## Configuration and secure handoff

Only the owner's server environment may contain `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. Do not paste keys in chat, source, command text or logs. `STRIPE_ACCOUNT_ID` identifies the intended HK MiniJungle account. `STRIPE_MODE` is `test` on the isolated Beta database and `live` on public production. `PAYMENTS_ENABLED` stays false until acceptance.

The owner needs to complete Stripe sign-in and any required two-factor/merchant verification. A registered account is not proof that charges and payouts are enabled. `scripts/check-stripe-account.mjs` makes read-only calls and prints only readiness flags, never keys or personal onboarding details. The current Stripe browser handoff is pending; no real provider transaction has been exercised.

After the API key has been securely placed in the existing protected runtime file, `scripts/configure-stripe-webhook.mjs` can register the exact app-origin endpoint and persist the returned signing secret there without displaying it. It does not delete existing endpoints or reveal an existing secret. Required snapshot events: checkout completed/async success/async failure/expiry; charge refunded; refund updated/failed; dispute created/updated/closed. Expected API version: `2026-11-18.endive`.

## Remaining release gates

December 1 checkpoint: Beta is deployed on `42bfecf` with open registration and test-only Stripe configuration; public production remains `4cbe1ce` with payments disabled. Genuine provider tests now cover card decline, successful hosted Checkout, simulated 3DS2, exact amount/account matching, persisted signed completion/refund callbacks, three harmless duplicate reconciliations, one grant per order, partial refund and full refund preserving the trial. Offered methods are card and Link. Follow-up source fixes for retained future renewals and truthful refund status have passed local regression and must replace the Beta image before final release. The owner is handling an overdue Stripe representative-identity requirement affecting payouts/payments; live keys, live readiness and actual owner-paid purchase remain unverified. Beta mail still uses its prior placeholder because copying production mail credentials into Beta was not authorized; the existing production sender accepted a synthetic test-address send, which is not proof of actual owner-inbox delivery.

1. Finish owner Stripe authentication, verify the account country/entity, charges and payouts, and install credentials through a secure server-only path.
2. Deploy the migration and payment code to isolated Beta with purchases disabled; retain its database/photo volumes and recoverable image.
3. Configure test credentials/webhook and run real Stripe sandbox checks: successful card, decline, authentication, cancellation, async payment, duplicate/delayed event, renewals, pending/failed/successful refund and dispute recovery. Synthetic database/provider fixtures are not this acceptance.
4. Verify registration, reset-password email delivery, existing accounts' actual membership state, mobile checkout/status and admin visibility. Keep existing records and do not silently grant new benefits to old accounts.
5. Take the encrypted public pre-switch backup, run the account/webhook readiness check with live credentials and deploy the exact verified image. Open `REGISTRATION_MODE=open` and `PAYMENTS_ENABLED=true` only after these gates. The owner performs any necessary genuine live purchase; automated tests must not charge a real card.
6. Recheck public legal/pricing pages, health, successful access grant and monitoring. Keep previous image/rollback settings and separate Beta intact.

## Evidence so far

- December 1 asynchronous-refund follow-up: a reproduced succeeded-then-failed refund previously left access revoked. The new per-refund ledger passes 23 isolated PostgreSQL cases across 24 migrations, including failed-refund restoration, stale-success rejection, retry with a new refund ID, and preservation of historical aggregate-only balances. Typecheck passes. Real provider acceptance and deployment of this follow-up remain pending.

- December 1 source follow-up: 779 regular passes; 20 isolated Stripe/PostgreSQL passes; 18 existing membership/PostgreSQL passes (one optional older-client case not rerun). Typecheck and scoped lint pass. Two new failure-first cases expose and then verify future paid-interval activation and non-overlapping renewal after an earlier refund. The activation case also starts a stored study attempt and reserves an AI quota slot, with no external AI call. Six bilingual component cases distinguish full/partial/no refund and hide revoked expiry. Actual Beta browser checks cover no-invite signup, exactly 168-hour trial, saved written work marked ungraded when AI is off, objective scoring/report persistence, one-time feedback retained across report navigation, 390px layout and real Stripe sandbox outcomes summarized above.

- Full GitHub [Production check 46400560964](https://github.com/bambi2008/alevel-apply-platform/actions/runs/46400560964) passes both jobs on source `4b8479938dc78a8f47d6a502b84c6c7f1c2f9ffe`: 772 regular cases, 18 real-browser E2E cases, Linux build/image, encrypted recovery and rollback. Ordinary CI skips the 37 opt-in database cases; separate local database evidence is listed below. This does not replace real Stripe sandbox or live merchant acceptance. The owner reports signing in, but the desktop-control runtime still cannot start after restart/reset; the independent browser does not share that session. Do not repeat login requests without first restoring access to the intended browser.

- 18 disposable-PostgreSQL Stripe cases pass, including stale closed-dispute ordering; 18 existing membership/database cases pass (one optional older-client case not rerun).
- Regular suite: 772 passed, no failures; database cases remain explicitly opt-in. The final focused HTTP/copy checks pass 16 cases.
- Signature/origin/consent/configuration and existing closed-checkout render checks: 20 passed.
- The final Next 16.4.6 build compiles, typechecks and generates 40 static pages. Its compiled server includes the final dispute-version guard. Changed-payment lint passes. Mobile English/Chinese purchase controls require both consents, omit browser-supplied prices, show recoverable request errors and fit 390px. Actual local self-registration succeeds without an invite and grants an active trial of exactly 168 hours. UI failure interception is explicitly a fixture, not a real Stripe sandbox payment.
- New production dependency audit reported seven Next.js moderate advisories (affected through 16.4.4, fixed from 16.4.5) and Effect template-literal ReDoS through 3.22.0. Next/eslint-config-next are patched to 16.4.6 and the single `@prisma/config>effect` copy to 3.22.1; the production audit now reports zero known vulnerabilities. The prior modified lockfile digest was `2CB0F91BC7B29B2CF2F54AFBC4BD035B2806DC70AFA22A47C8CD58A36156A256`; the patched digest is `5D506E0C9117804F3E155FE54CB3394B6376A00F22A4CC56307C9EB6E0DA60A5`. This is checkout verification, not evidence that the running public image is patched. No project major-version migration was introduced.

References: [Stripe fulfillment](https://docs.stripe.com/checkout/fulfillment?ui=full-page), [webhooks](https://docs.stripe.com/webhooks), [go-live](https://docs.stripe.com/get-started/checklist/go-live), [HK agreement](https://stripe.com/en-hk/legal/ssa), [privacy](https://stripe.com/privacy).
