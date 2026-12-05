---
title: 'When is it safe to retry a payment?'
description: 'A failed Lightning payment from a Cashu wallet can mean "it did not happen" or "we do not know yet". Telling them apart is the difference between a smooth checkout and paying a creator twice.'
pubDate: '2026-12-05'
topics: ['Cashu', 'Lightning', 'Payments', 'Reliability']
kind: 'note'
status: 'Technical note'
project: 'fanfares'
---

## Two kinds of failure

When a buyer on Fanfares pays for content, their in-app Cashu wallet pays each recipient's Lightning invoice. A purchase can be split across several people: the creator, collaborators, and a referrer. Each share is a separate Lightning payment.

Lightning payments fail. Routes go missing, nodes go offline, liquidity runs out. The question that matters is not *whether* a payment failed, but *how*:

- **Definitely failed.** The money did not move. Retrying is safe and is what the buyer wants.
- **Unknown.** The request may still be running somewhere. Retrying might pay the recipient twice.

Treating every failure as the first kind risks double payment. Treating every failure as the second kind turns a temporary routing hiccup into a dead purchase. For a while, our checkout did the second, and this note is about fixing that safely.

## How a Cashu wallet pays a Lightning invoice

In Cashu, a wallet holds e-cash tokens issued by a mint. To pay a Lightning invoice, the wallet asks the mint to *melt* tokens: the mint takes the tokens and pays the invoice from its own Lightning node. NUT-05 defines the flow [1]:

1. The wallet requests a **melt quote** for the invoice. The mint returns the amount and fee reserve.
2. The wallet sends tokens to pay the quote.
3. The mint tries to pay the invoice. The quote's state is `UNPAID`, `PENDING`, or `PAID`.

The wallet can ask for the quote's state at any time. That gives us something better than guessing: the mint is the authority on whether its own payment happened.

## The production symptom

Buyers saw messages like:

> mint.example could not send this Lightning payment (FAILURE_REASON_NO_ROUTE). Try again in a moment, or switch to another mint in your wallet.

That is the raw output of the mint's Lightning node, with a second instruction underneath. Worse, the purchase was over. A temporary routing failure, which often succeeds seconds later, ended the checkout.

There was a deeper bug behind it. When the melt call threw an error, the share was recorded as *pending*. Retrying skipped pending shares. The quote stayed pending in our records until it expired, the checkout counted the share as submitted, "Pay all" had nothing left to pay, and the backend would not release the content key because the payment was incomplete. The buyer was stuck.

## The rule we settled on

The fix comes down to one question: **did the mint answer?**

**The mint answered, so retrying is safe.** If the melt fails with an error that comes from the mint itself, the mint has processed the request and decided. That covers an explicit mint error, or an HTTP 4xx other than 408 (timeout) and 429 (rate limit). If the quote then reads `UNPAID`, the melt is over and the money did not move.

**No answer, so this is ambiguous.** A network failure, a timeout, rate limiting, or a 5xx from a gateway in front of the mint means the request may still be running. A replacement payment could pay the recipient twice. These stay pending, and only quote expiry proves a lost request will never run.

On top of that rule:

- **Retry routing failures automatically, on the same invoice.** A routing failure is retried up to two times, after 2 and 5 seconds, using the *same* invoice. A Lightning invoice can be paid at most once, so even if something goes wrong, the recipient cannot be paid twice for it. The session is not renewed between attempts.
- **Clear the dead quote before waiting,** and record each new attempt's quote, so a crash mid-retry leaves an accurate record.
- **Allow for proofs that are briefly locked.** Right after a failed melt, the tokens it used can stay `PENDING` at the mint for a moment. A balance shortfall immediately after a routing failure is retried too, instead of being reported as "insufficient funds".
- **Never retry** pending, invalid-invoice, or unexplained failures.

## Saying it plainly

The error box changed as well. A small function classifies a mint failure as routing, invalid invoice, mint trouble, or unknown, and returns one plain sentence with one next step. The mint's own message goes to the logs, never to the screen. The second instruction became a reassurance, because for routing failures the checkout is now already retrying.

For split purchases, the checkout also shows honest progress: which shares are paid, which are pending, and what is left to pay, instead of a single spinner.

## The general lesson

Every payment system has this problem, not only Cashu. Card networks and banks solve it with idempotency keys: the client sends a unique key with each payment request, and the server guarantees that repeating a request with the same key does nothing new [2].

Lightning gives a similar guarantee for free: an invoice has one payment hash and can be paid once. The safe retry is a retry *of the same invoice*. The dangerous one is asking for a new invoice because the old one "failed", when it might not have.

So before retrying any payment, ask two questions:

1. Do I know the previous attempt is finished? Only an answer from the party doing the payment counts, or proof that the request has expired.
2. If I am wrong, does the retry reuse something that can only be paid once?

If the answer to either is yes, retry. If both are no, wait.

## References

1. Cashu contributors. [NUT-05: Melting tokens](https://github.com/cashubtc/nuts/blob/main/05.md).
2. Stripe. [Idempotent requests](https://docs.stripe.com/api/idempotent_requests).
3. Lightning Network contributors. [BOLT 11: Invoice Protocol for Lightning Payments](https://github.com/lightning/bolts/blob/master/11-payment-encoding.md).
