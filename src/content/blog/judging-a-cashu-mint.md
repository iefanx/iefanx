---
title: 'Judging a Cashu mint before trusting it with money'
description: 'A proposal for combining social signals and measured behaviour into an honest, explainable picture of a Cashu mint, for wallets that have to pick one.'
pubDate: '2026-12-05'
topics: ['Cashu', 'Nostr', 'Payments', 'Measurement']
kind: 'research'
researchQuestion: 'Which observable signals predict that a Cashu mint will pay out reliably, and how should a wallet present them?'
method: 'Active probing · NIP-87 signal analysis · user-facing evaluation'
evaluation: 'Melt success, uptime, signal agreement, user comprehension'
status: 'Draft proposal'
project: 'fanfares'
---

## Abstract

Cashu wallets hold money at mints. A mint holds the Bitcoin, issues the e-cash, and pays Lightning invoices on the user's behalf. Choosing a mint is therefore a custody decision, often made by a person who has never heard of the mint before. Today wallets offer curated lists, community recommendations, or nothing. This proposal asks which signals actually predict good mint behaviour, and how to present them so a user understands what they are choosing. It builds on a mint picker I built for Fanfares and reports no measured results yet.

## Background

**Custody.** Cashu is a Chaumian e-cash protocol [1]. Its privacy comes from blind signatures: the mint cannot link the tokens it issued to the tokens it later redeems. Its risk comes from custody: the mint holds the backing Bitcoin and can refuse to honour tokens, go offline, or disappear.

**Discovery.** NIP-87 defines how mints announce themselves on Nostr (kind 38172) and how users recommend them (kind 38000) [2]. Recommendations can include a short review. NIP-87 deliberately defines no numeric rating.

**What wallets do today.** For Fanfares, I built mint discovery that collects NIP-87 announcements and recommendations, normalizes mint URLs so the same mint is not counted twice, and shows a community score. Because NIP-87 has no rating, the score is a display aid only, derived from volume:

```text
score = min(5, 2 + log2(2 × reviews + recommendations + 1))
```

A mint with no signals shows no score rather than a low one. Separately, the payment backend accepts locked e-cash only from mints that passed manual tests, and the wallet falls back to a short curated list when discovery returns nothing.

That combination works, but it is a judgement call. Recommendation counts can be gamed with throwaway keys, a mint popular last year may be failing today, and none of it is measured.

## Research questions

1. **Validity:** Do social signals (recommendation and review counts, recommender reputation) agree with measured behaviour?
2. **Measurement:** Which cheap, non-custodial probes best predict a mint's reliability?
3. **Robustness:** How easily can each signal be inflated, and which weighting of recommenders resists it?
4. **Presentation:** How should a wallet show this so users make better choices without false precision?

## Method

### Social signals

Collect kind 38000 and 38172 events from a fixed set of relays. For each recommender, compute a simple reputation from public data: account age, whether they are followed by accounts the user follows, and whether they have published anything besides recommendations. Compare raw counts with reputation-weighted counts.

### Behavioural probes

For a panel of mints, probe regularly without holding meaningful funds:

- **Availability:** the mint's info endpoint (NUT-06) [3] and key sets respond, and advertise the features a wallet needs.
- **Issuance:** request a mint quote (NUT-04) [4] for a small amount and record response time.
- **Payout:** with a small test balance, request melt quotes (NUT-05) [5] for invoices to a node the study controls, and pay some of them. Record success, routing failures, fee reserve compared with actual fee, and time to settle. This is the measurement that matters most, because it is the mint doing what users rely on it for.
- **Correctness:** verify DLEQ proofs on issued tokens (NUT-12) [6], and use the state check (NUT-07) [7] to confirm spent tokens report spent.

Test balances are kept to a few hundred sats per mint and withdrawn at the end.

### Presentation study

Show users several versions of a mint picker: a single star score, separate social and measured signals, and plain-language statements such as "paid 49 of 50 test invoices in the last 30 days". Measure which mint they choose, and whether they can say afterwards what the information meant.

## Analysis

- Rank correlation between social signals and measured payout reliability.
- A comparison of raw counts, reputation-weighted counts, and measured reliability as predictors of later failures, using a held-out period.
- A simulated inflation attack: how many fresh keys are needed to move a mint into the top results under each weighting.
- Comprehension and choice quality across picker designs.

## Expected contribution

An open dataset of mint behaviour over time, a recommender-weighting scheme with measured resistance to inflation, and a picker design that tells users what is known about a mint instead of compressing it into stars. If the results support it, the Fanfares mint picker will replace its volume-based score with measured, explainable signals.

## Limitations and ethics

Probes measure a mint's behaviour toward small test payments, which may differ from its behaviour toward large ones. A mint that behaves well can still exit with its users' funds. No signal removes custody risk, and the picker must say so. Probe load will be kept low, and mint operators will be able to see the study's methodology and contact it.

## References

1. Cashu contributors. [NUT-00: Notation, utilization, and terminology](https://github.com/cashubtc/nuts/blob/main/00.md).
2. Nostr protocol contributors. [NIP-87: Ecash Mint Discoverability](https://github.com/nostr-protocol/nips/blob/master/87.md).
3. Cashu contributors. [NUT-06: Mint information](https://github.com/cashubtc/nuts/blob/main/06.md).
4. Cashu contributors. [NUT-04: Mint tokens](https://github.com/cashubtc/nuts/blob/main/04.md).
5. Cashu contributors. [NUT-05: Melting tokens](https://github.com/cashubtc/nuts/blob/main/05.md).
6. Cashu contributors. [NUT-12: Offline ecash signature validation](https://github.com/cashubtc/nuts/blob/main/legacy/12.md).
7. Cashu contributors. [NUT-07: Token state check](https://github.com/cashubtc/nuts/blob/main/07.md).
8. Chaum, D. Blind signatures for untraceable payments. *Advances in Cryptology: Proceedings of CRYPTO '82*, Springer, 1983.
