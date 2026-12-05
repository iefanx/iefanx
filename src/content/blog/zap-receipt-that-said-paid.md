---
title: 'The receipt that said paid'
description: 'Why a Nostr zap receipt is only proof of payment after you check who signed it, and the eight checks a client needs before it believes one.'
pubDate: '2026-12-05'
topics: ['Nostr', 'Lightning', 'Payments', 'Security']
kind: 'note'
status: 'Technical note'
project: 'fanfares'
---

## The bug

Fanfares shows a buyer that they own a piece of content once their payment is confirmed. For Lightning payments, the confirmation is a zap receipt: a Nostr event of kind 9735 that says a payment was made to a creator for a piece of content.

For a while, the client could show "Paid" for content nobody had paid for. The cause was simple. A zap receipt is just a Nostr event, and anyone can publish one. The client checked that a receipt existed, named the right creator, and pointed at the right content. It did not check who signed it.

This note explains why that check matters, and lists everything a client needs to verify before trusting a receipt.

## How zaps work

NIP-57 defines Lightning zaps [1]. The flow has three parties: the payer's client, the recipient's Lightning service (an LNURL server [2]), and Nostr relays.

1. The payer's client creates a **zap request**, a kind 9734 event signed by the payer. It names the recipient, the content, and the amount.
2. The client sends the zap request to the recipient's LNURL server, which returns a Lightning invoice. The invoice's description hash commits to the zap request.
3. The payer pays the invoice.
4. When the invoice is paid, the LNURL server publishes a **zap receipt**, a kind 9735 event. It contains the paid invoice and the original zap request.

The key detail is step 4. The receipt is meaningful only because the LNURL server, the party that actually saw the payment arrive, signed it. The server announces which Nostr key it signs with in its LNURL-pay response, as `nostrPubkey`. A receipt signed by any other key proves nothing.

## The fix: check the signer, then everything else

The fix records the LNURL server's `nostrPubkey` when the client requests the invoice, and passes it to receipt validation. The validator now rejects a receipt unless all of these hold:

1. **It is a kind 9735 event.**
2. **It is signed by the recipient's LNURL server.** The receipt's `pubkey` must equal the `nostrPubkey` from the LNURL-pay response. This is the check that was missing.
3. **It names exactly one recipient, and it is the right one.** Exactly one `p` tag, equal to the creator being paid.
4. **It points at the right content.** The `e` tag (event ID) or `a` tag (addressable content) matches what is being bought.
5. **It embeds a valid zap request.** The `description` tag parses as a kind 9734 event with a valid signature.
6. **The zap request came from this buyer.** Its `pubkey` is the buyer's key, and if the receipt carries an uppercase `P` tag for the sender, it must match too.
7. **The zap request matches the receipt.** Same single recipient, same content.
8. **The amount matches.** If the zap request has an `amount` tag, the amount in the paid `bolt11` invoice, in millisatoshis, must equal it exactly.

NIP-57's appendix on validating receipts describes several of these checks [1]. The point of writing them down as one function with its own tests is that each check closes a different forgery: a receipt for someone else's purchase, a receipt for a cheaper item, or a receipt invented outright.

The fix shipped with tests for the main forgeries: a receipt signed by a key other than the LNURL server's, a zap request signed by someone other than the buyer, an embedded request with an invalid signature, and an invoice for the wrong amount. A follow-up change trims and validates the `nostrPubkey` value from the LNURL server, because a key with a stray space or wrong length should fail closed, not quietly disable the signer check.

## What a receipt still does not prove

Even a fully valid receipt is a claim by the recipient's Lightning service. It is not a payment proof in the cryptographic sense. A Lightning payment preimage would be, but zap receipts do not have to include one, and the payer's wallet usually does not share it with the client.

So the trust model is: *the recipient's chosen service says it was paid*. For a creator selling their own work, that is reasonable. The service is the creator's own choice, and it is the one receiving the money. But it means two things for a marketplace:

- **Access decisions belong on the server.** What a client displays is a convenience. The decision to release a content key should be made by a backend that verifies the payment itself, with the same checks. Fanfares' Workers backend validates receipts before it releases keys.
- **Different payment rails need different checks.** Cashu payments arrive as e-cash proofs, which the receiver can verify with the mint directly. That is a stronger guarantee than a third-party receipt, and part of why Fanfares added Cashu.

## Takeaway

On Nostr, every event is a claim, signed by someone. Before acting on it, ask who signed it and why they are the right party to make that claim. For zap receipts, the answer is the recipient's LNURL server and nobody else.

## References

1. Nostr protocol contributors. [NIP-57: Lightning Zaps](https://github.com/nostr-protocol/nips/blob/master/57.md). See Appendix F on validating zap receipts.
2. LNURL contributors. [LUD-06: payRequest base spec](https://github.com/lnurl/luds/blob/luds/06.md).
3. Nostr protocol contributors. [NIP-01: Basic protocol flow description](https://github.com/nostr-protocol/nips/blob/master/01.md).
