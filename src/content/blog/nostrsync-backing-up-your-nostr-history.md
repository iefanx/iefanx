---
title: 'NostrSync: your Nostr history is only as safe as the relays that kept it'
description: 'Notes from building and maintaining a browser tool, since 2023, that downloads a backup of your Nostr events and rebroadcasts them to hundreds of relays.'
pubDate: '2026-12-05'
topics: ['Nostr', 'Data Ownership', 'Web Platform']
kind: 'note'
status: 'Case study'
project: 'nostrsync'
---

## Owning your keys is not owning your data

On Nostr, your identity is a key pair. No company can take your account away, because there is no account, only a key. That is a real kind of ownership.

Your posts are a different story. They live on relays, servers run by whoever chooses to run them. A relay can go offline, delete old events to save space, or ban you. Your notes are signed by you, so nobody can forge them, but nothing guarantees anyone keeps them.

I built [NostrSync](https://github.com/iefanx/NostrSync) in 2023 to close that gap. It does two things:

1. **Back up.** Find every event you have published, and every event that mentions you, across as many relays as possible, and download them as a file.
2. **Rebroadcast.** Send your events, from the relays or from a backup file, to relays that do not have them yet.

It runs entirely in the browser. There is no server, no account, and nothing to trust with your key, because backup only needs your public key and rebroadcasting only sends events you already signed.

## Finding your events

Nostr has no global index. To find your history, you have to ask relays one by one. NostrSync sends each relay two filters, as defined in NIP-01 [1]:

```json
[{ "authors": ["<your pubkey>"] }, { "#p": ["<your pubkey>"] }]
```

The first finds everything you wrote. The second finds replies, mentions, reactions, and zaps that tag you.

A few rules keep the result useful:

- **Deduplicate by event ID.** The same event comes back from dozens of relays. Each is stored once.
- **Skip other people's contact lists.** A kind 3 event from someone who follows you tags you, but it is their whole follow list, often very large, and not yours to back up.
- **Stop on silence.** A relay that sends nothing for 10 seconds is closed. A relay that sends `EOSE` (end of stored events) is done.

## Asking 300 relays without melting the browser

The relay list comes from a scored directory of public relays, with a bundled copy as a fallback. It also adds the relays listed in your own relay list (NIP-65) [3] and any you add yourself. A typical run talks to more than 300 relays.

Opening 300 WebSockets at once is a good way to hang a phone. NostrSync uses a sliding-window pool instead: a fixed number of connections at a time, and as soon as one relay finishes, the next one in the queue starts. Throughput stays high without a burst of connections.

The interface was its own bottleneck. Rebuilding the status list for hundreds of relays many times a second, as events streamed in, made the page sluggish. Status updates are now batched and redrawn at most every half second.

## Making a backup file that does not crash the tab

A heavy Nostr user can have hundreds of thousands of events. Building one giant JSON string to download can exhaust a tab's memory.

Backups are written as JSON Lines: one event per line [2]. The file is built as a chain of small blobs instead of one large string, and serialization runs in a Web Worker so the page stays responsive. JSON Lines is also easy for other tools to stream, which matters for a format meant to outlive the tool that made it.

## Rebroadcasting politely

Sending many thousands of events to a relay as fast as possible gets you rate-limited, or disconnected, or both.

The broadcaster sends events in batches and watches the socket's `bufferedAmount`. When more than 512 KB is waiting to go out, it pauses until the buffer drains. It yields to the browser's event loop between batches, and the pace and the number of simultaneous connections are adjustable. Being polite to relays is not just manners. It is how the rebroadcast actually lands.

## What three years of maintenance taught me

- **The network changes underneath you.** Relays come and go constantly. A hard-coded relay list goes stale within months. A scored directory plus a fallback has held up far better.
- **Browsers are capable, but you have to respect their limits.** Most of the work since the first version has been performance: connection pools, batched UI updates, workers, and streaming file output.
- **Ownership needs tooling.** A protocol that lets you own your data still needs tools that make owning it practical. A backup you can make in one click is worth more than one that needs a script.

## Open questions

NostrSync answers "where are my events now?" for one person at one moment. It does not answer how durable Nostr storage is in general: how many relays hold a typical event, and how fast that number decays. I wrote that up as a [research proposal](/blog/how-many-relays-remember-you/).

## References

1. Nostr protocol contributors. [NIP-01: Basic protocol flow description](https://github.com/nostr-protocol/nips/blob/master/01.md).
2. [JSON Lines](https://jsonlines.org/).
3. Nostr protocol contributors. [NIP-65: Relay List Metadata](https://github.com/nostr-protocol/nips/blob/master/65.md).
