---
title: 'Reading a marketplace back from the relays'
description: 'Building Fanfares Index: a crawler, SQLite store, and JSON API that reconstruct every public release, payment, and comment on a Nostr marketplace from signed events alone.'
pubDate: '2026-12-05'
topics: ['Nostr', 'Data Engineering', 'Open Data']
kind: 'note'
status: 'Case study'
project: 'fanfares'
---

## A marketplace with no database of record

On a conventional marketplace, the company's database is the truth. On Fanfares, much of the truth is public. Releases are Nostr events signed by their creators. Lightning zaps and Cashu nutzaps produce public receipts. Comments, reactions, and reposts are events too. All of it sits on relays anyone can read.

That raises a question I wanted a concrete answer to: **can you reconstruct the marketplace from the relays alone?** Fanfares Index is my answer. It is a crawler, a store, a JSON API, and a small explorer that rebuild the public picture of Fanfares, including releases, sales, payments, comments, and the people behind them, from signed events.

## What counts as "on Fanfares"

Nostr content does not carry an app field. Fanfares marks its content with a NIP-89 handler reference: an `a` tag pointing at the Fanfares application announcement [1]. That tag is the entry point. Everything else is found by following references outward:

| Role | Kinds | Found by |
| --- | --- | --- |
| Content | 1, 30023, and Fanfares' own media kinds | the Fanfares NIP-89 `a` tag |
| Payments | 9735 (zap receipts), 9321 (nutzaps) | `#a` or `#e` pointing at Fanfares content |
| Conversation | 1111, 1, 7, 6, 16, 5 | `#a` or `#e` pointing at Fanfares content |
| People | 0, 3, 10002, 10019 | every creator, buyer, payer, and commenter |

The crawl runs in three phases to match: **content**, then **activity** that references the content, then **people** who appear anywhere in either.

## Store the evidence once, derive everything else

Every raw event is stored once, verbatim, as signed JSON. Its `a`, `e`, `p`, and `P` tags go into a reference table so lookups by content or person are fast. Every other table is derived from those events and rebuilt after each sync:

- **content:** the latest revision of each addressable item, its metadata, and whether it looks like a test or staging post.
- **payments:** one row per payment leg, with the amount taken from the `bolt11` invoice or the Cashu proofs.
- **purchases:** two kinds, kept apart on purpose. *Verified* purchases come from the Fanfares backend's own records. *Receipt* purchases are inferred: a buyer's payments to an item that add up to its price.
- **profiles, wallets, follows:** from kinds 0, 10019, and 3.

Keeping verbatim events as the only source means the derived tables can be thrown away and rebuilt when the parsing logic improves. Keeping the two kinds of purchase separate means the index never presents an inference as a fact.

The store is SQLite through Node's built-in `node:sqlite` module, so the whole index is one file with no database server.

## Crawling relays that do not want to give you everything

Relays cap how many events one request returns. Ask for "all Fanfares content" and you may get the newest 500 and silence about the rest.

**Paginate backwards in time.** Each filter is repeated with `until` set just below the oldest event of the last full page, until a page comes back short or contains nothing new. Results are deduplicated by event ID across pages and relays.

**Chunk long filters.** Activity and people lookups can involve thousands of IDs or public keys. Relays reject very long filters, so the lists are split into chunks of 100, with up to three chunks in flight per relay.

**Give up on a relay that is having a bad day.** A relay that refuses two chunks in a row, having returned nothing, is skipped for the rest of that run instead of waiting out every timeout.

**Re-read a little overlap.** Incremental runs start three days before the last successful run. Events can arrive at a relay late, or with a `created_at` in the past, and the overlap catches them. A full sync re-reads every relay's whole history when needed.

The server syncs every 15 minutes, streams sync progress to the explorer over server-sent events, and serves the API and a no-build explorer written as plain ES modules.

## A known limitation

Backward pagination with `until = oldest - 1` can skip events that share the exact second of the page boundary but did not fit in the page. Nostr timestamps have one-second resolution, so on a busy relay this is possible. Setting `until` to the oldest timestamp itself, and relying on ID deduplication to discard the repeats, closes the gap at the cost of re-reading a few events per page. The three-day overlap on incremental runs makes a permanent miss unlikely but not impossible.

## What it showed

- **Public data is enough for most questions.** Who published what, who paid whom, how much, and who talked about it can all be answered from relays.
- **But not for all of them.** Encrypted content is opaque by design, some payments leave no public receipt, and inferring a purchase from receipts is a heuristic. The index keeps backend-verified purchases separate for exactly this reason.
- **Relays are an unreliable archive.** Different relays return different subsets. Coverage depends on asking several and paginating carefully. The same lesson came up years earlier in [NostrSync](/blog/nostrsync-backing-up-your-nostr-history/).

## References

1. Nostr protocol contributors. [NIP-89: Recommended Application Handlers](https://github.com/nostr-protocol/nips/blob/master/89.md).
2. Nostr protocol contributors. [NIP-57: Lightning Zaps](https://github.com/nostr-protocol/nips/blob/master/57.md).
3. Nostr protocol contributors. [NIP-61: Nutzaps](https://github.com/nostr-protocol/nips/blob/master/61.md).
4. Nostr protocol contributors. [NIP-01: Basic protocol flow description](https://github.com/nostr-protocol/nips/blob/master/01.md).
