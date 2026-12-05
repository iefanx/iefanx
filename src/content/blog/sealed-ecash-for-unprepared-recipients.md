---
title: 'Paying someone who has not set up a wallet'
description: 'A proposal, with a working prototype, for paying a Nostr user with e-cash locked 2-of-2 so that only they can claim it, even before they have a Cashu wallet.'
pubDate: '2026-12-05'
topics: ['Cashu', 'Nostr', 'Payments', 'Cryptography']
kind: 'research'
researchQuestion: 'Can a buyer pay a recipient with no wallet, verifiably and instantly, so that only the recipient can ever claim the money?'
method: 'Protocol design · prototype · adversarial testing'
evaluation: 'Claim safety, collusion resistance, stranded-funds rate'
status: 'Draft proposal'
project: 'fanfares'
---

## Abstract

Split payments on Fanfares pay several people for one purchase: a creator, collaborators, a referrer. Each recipient needs a way to be paid. Many Nostr users have a Lightning address. Some have published a Cashu wallet for receiving nutzaps. Some have neither. Today, a recipient with no payment method blocks publishing or checkout.

This proposal describes *sealed e-cash*: the buyer pays such a recipient with Cashu tokens locked so that spending them needs two keys, and both keys are encrypted to the recipient's Nostr identity. The buyer cannot take the money back, the service cannot take it, and the recipient can claim it later with nothing more than their normal Nostr signer. A prototype exists. This document states the design, its trust assumptions, and how it should be evaluated before production use. It does not claim the design is secure.

## Background

**Cashu** is a Chaumian e-cash protocol. A mint issues blind-signed tokens backed by Bitcoin it holds [1]. Tokens can carry spending conditions: NUT-10 defines the format, and NUT-11 defines pay-to-public-key (P2PK) locks, including multisignature locks that need *n* of several keys [2][3]. NUT-12 lets a wallet verify, offline, that the mint really signed a token (a DLEQ proof) [4]. NUT-07 lets anyone ask the mint whether a token is still unspent [5].

**NIP-61** defines nutzaps: Cashu payments on Nostr [6]. A user who wants to receive them publishes a kind 10019 event naming their mints and a public key to lock tokens to. Without a 10019, there is nothing to lock to.

**NIP-44** defines authenticated encryption between Nostr keys [7]. Any Nostr signer that supports it can decrypt a message addressed to its user, without exposing the private key to the app.

## Research question

Can a buyer pay a recipient who has no wallet and no published payment key, in a way that:

1. the service can verify instantly, so the buyer gets access at once,
2. only the recipient can ever claim, and
3. the recipient can claim later using only their Nostr signer?

## Proposed design

Two key pairs lock each payment, one made by each party that must not be able to spend alone:

- **K1** is generated fresh by the buyer's client for this payment.
- **K2** is derived by the service for this order, from a master secret with HKDF and the order ID.

The flow:

1. **Quote.** The buyer's client asks the service for a quote, authenticated with NIP-98 [8]. The service returns an order ID, the public key K2, and the private half *k2* encrypted to the recipient with NIP-44.
2. **Lock.** The buyer's client generates *k1*, encrypts it to the recipient with NIP-44, and checks it can decrypt the result before going on. It then swaps its tokens at the mint for new tokens locked P2PK 2-of-2 to K1 and K2, with no refund key and no time lock.
3. **Settle.** The service checks the locked tokens: the DLEQ proofs verify against the mint's keys, the lock has exactly the expected shape, the amount is right, and the mint reports the tokens unspent. It records the tokens and marks the order paid. Access is released.
4. **Deliver.** Both encrypted halves travel with the payment record to the recipient.
5. **Claim.** Whenever the recipient signs in, their client decrypts both halves with their signer, signs the swap with *k1* and *k2*, and moves the tokens into their own wallet. The service confirms with the mint that the tokens are now spent.

## Trust assumptions

- **The buyer** holds *k1* but never *k2*. They cannot reclaim the money alone.
- **The service** can re-derive *k2* but never sees *k1*. It cannot spend alone.
- **The recipient** is the only party that can decrypt both halves.
- **The mint** holds the Bitcoin backing the tokens, as with all Cashu. It can refuse to honour them. That custody risk applies for as long as the tokens are unclaimed.

The critical assumption is **no collusion between buyer and service**. Together they hold both halves and could reclaim the payment. For a marketplace that is also the party paying out, this is weaker than a fully trustless design, but stronger than the usual alternative, where the service simply holds the recipient's money.

## Threat model and open problems

**Stranded funds.** With no refund path, a payment to someone who never signs in is locked forever. NUT-11 supports time locks with refund keys [3]. Adding a refund to the buyer after a long time lock would trade stranded funds for a new risk: a recipient who claims late finds the money gone. The right period, and whether refunds should go to the buyer or elsewhere, is an open question.

**Dust.** Claiming costs a mint fee. A share so small that the fee would consume it should not be sent this way. The prototype refuses sealed shares under 2 sats at publish time.

**Signer support.** The design depends on the recipient's signer supporting NIP-44 decryption: browser extensions, and remote signers through NIP-46. Signers that do not support it cannot claim.

**Mint selection.** The buyer's mint and the recipient's eventual mint may differ. Locked tokens are only as good as the mint that issued them, so the service only accepts mints that pass its tests.

**Key derivation.** If the master secret behind *k2* leaks, an attacker who also obtains *k1* (for example by compromising a buyer's device) can spend. *k2* derivation should be versioned so the master can be rotated for new orders.

## Evaluation plan

**Phase 0: prove the assumptions** against a local test mint and each candidate production mint. A token locked 2-of-2 must be refused with one signature and accepted with both. DLEQ proofs must verify offline. The state check must report unspent before a claim and spent after. Common signers must decrypt NIP-44 envelopes correctly. If any of these fail, the design fails.

**Phase 1: adversarial tests.** Attempt a claim with one half only. Replay a settle request. Submit tokens with a different lock shape, a refund key, extra keys, or a wrong amount. Submit tokens already spent. Submit tokens from an unlisted mint. Each must be rejected.

**Phase 2: limited production trial** with a per-order cap and a daily cap per recipient. Measure the claim rate over time, time to first claim, how much value remains unclaimed, claim failures by signer, and fees as a share of payment size.

Success means no claim by anyone but the recipient in testing, and a stranded-funds rate low enough to justify the design over the alternative of holding funds in custody.

## Limitations

This is a single-service design with an explicit non-collusion assumption. It does not remove mint custody risk. It has been prototyped, not audited, and no production measurements exist yet.

## References

1. Cashu contributors. [NUT-00: Notation, utilization, and terminology](https://github.com/cashubtc/nuts/blob/main/00.md).
2. Cashu contributors. [NUT-10: Spending conditions](https://github.com/cashubtc/nuts/blob/main/10.md).
3. Cashu contributors. [NUT-11: Pay-to-Pubkey (P2PK)](https://github.com/cashubtc/nuts/blob/main/legacy/11.md).
4. Cashu contributors. [NUT-12: Offline ecash signature validation](https://github.com/cashubtc/nuts/blob/main/legacy/12.md).
5. Cashu contributors. [NUT-07: Token state check](https://github.com/cashubtc/nuts/blob/main/07.md).
6. Nostr protocol contributors. [NIP-61: Nutzaps](https://github.com/nostr-protocol/nips/blob/master/61.md).
7. Nostr protocol contributors. [NIP-44: Encrypted Payloads (Versioned)](https://github.com/nostr-protocol/nips/blob/master/44.md).
8. Nostr protocol contributors. [NIP-98: HTTP Auth](https://github.com/nostr-protocol/nips/blob/master/98.md).
9. Chaum, D. Blind signatures for untraceable payments. *Advances in Cryptology: Proceedings of CRYPTO '82*, Springer, 1983.
