---
title: 'How many relays remember you?'
description: 'A measurement proposal for how durable Nostr storage really is: how many relays hold a typical event, and how fast that number decays.'
pubDate: '2026-12-05'
topics: ['Nostr', 'Measurement', 'Data Ownership']
kind: 'research'
researchQuestion: 'How many independent relays hold a given Nostr event over time, and what predicts whether it survives?'
method: 'Longitudinal measurement · public relay sampling'
evaluation: 'Replica counts, survival curves, publisher-relay coverage'
status: 'Draft proposal'
project: 'nostrsync'
---

## Abstract

Nostr gives users ownership of their identity, but storage of their events depends on relays that make no promises. Users, client developers, and tool builders all reason about durability with folklore: "publish to a few big relays and it will be fine". This proposal describes a longitudinal measurement of how many relays hold a sample of events, how that count changes over months, and which factors predict survival. It reports no results yet. The method is designed to be cheap, reproducible, and respectful of relay operators.

## Motivation

Since 2023 I have maintained [NostrSync](/blog/nostrsync-backing-up-your-nostr-history/), a tool that collects a user's events from hundreds of relays and rebroadcasts them. Each run shows which relays returned which of one user's events at one moment. That is useful for a backup, but it cannot answer the general question of how durable Nostr storage is.

The answer matters in practice. If a typical event survives on many relays for years, backups are a nice extra. If most events end up on one or two relays within months, every client should treat rebroadcasting and backup as core features, and the protocol's ownership story needs an asterisk.

## Research questions

1. **Replication:** When an event is first observed, on how many relays from a fixed panel does it appear?
2. **Decay:** How does that count change over 3, 6, and 12 months?
3. **Predictors:** Which properties predict survival: event kind, size, author activity, whether the author publishes a relay list (NIP-65) [1], and which relays the author lists?
4. **Outbox coverage:** For authors with a relay list, how often are their events still available on at least one of their own listed relays? This is the property the outbox model relies on.

## Method

**Relay panel.** Choose a fixed panel of public relays at the start, stratified by size, software, and policy (open, paid, restricted). Record each relay's NIP-11 information document [2]. Keep the panel fixed for the study, and record relays that disappear as an outcome, not as noise.

**Event sample.** Sample events as they are published, by listening to a subset of panel relays over several days. Stratify by kind: short notes, long-form articles, reactions, and replaceable events such as profiles and relay lists. Store only event IDs, kinds, sizes, authors, and timestamps, never content.

**Probing.** At fixed intervals, ask every panel relay for every sampled ID with a filter of the form `{"ids": [...]}` [3], in chunks small enough that relays accept them. Record found, not found, or error per relay per probe. An error is not evidence of deletion. Replaceable events are handled separately, because a newer version legitimately replaces an older one.

**Load and etiquette.** Query slowly, honour rate limits and `CLOSED` messages, identify the client in a way operators can contact, and publish the panel and probe schedule. No writes are made to any relay during the study.

## Analysis

- **Replica distribution** at first observation and at each later probe.
- **Survival curves** (Kaplan–Meier) for the time until an event is held by fewer than *k* panel relays, for *k* = 1, 3, and 5, with relay outages treated as censored rather than as deletions.
- **Predictors** with a Cox proportional hazards model on the properties above.
- **Outbox coverage** as the fraction of events from relay-list authors still available on at least one listed relay.

Survival analysis fits because the study ends while many events are still alive, and naive averages would understate their lifetimes.

## Threats to validity

- **Panel bias.** Any fixed panel misses relays. Results describe the panel, not the whole network. Stratification and publishing the panel make this explicit.
- **Probing changes behaviour.** Requests could keep events "warm" on relays that evict by access time. Spacing probes and comparing a probed subsample with one checked only at the end measures this.
- **Deletion requests.** Some disappearances are intended: users publish deletion events (NIP-09) [4]. These are recorded and analysed separately.
- **Ethics.** Event IDs and author keys are public, but the published dataset will aggregate by kind and relay rather than list individual authors.

## Expected contribution

A public dataset and methodology for Nostr event durability, and evidence-based guidance for clients: how many relays to publish to, which kinds of events need rebroadcasting, and how much the outbox model can be relied on for old content. If results support it, NostrSync will gain a "durability report" showing users which of their events are at risk.

## Limitations

This study measures availability on public relays only. It cannot see private or personal relays, local backups, or archives, which may hold many events the panel has lost. It measures what relays return, not what they store.

## References

1. Nostr protocol contributors. [NIP-65: Relay List Metadata](https://github.com/nostr-protocol/nips/blob/master/65.md).
2. Nostr protocol contributors. [NIP-11: Relay Information Document](https://github.com/nostr-protocol/nips/blob/master/11.md).
3. Nostr protocol contributors. [NIP-01: Basic protocol flow description](https://github.com/nostr-protocol/nips/blob/master/01.md).
4. Nostr protocol contributors. [NIP-09: Event Deletion Request](https://github.com/nostr-protocol/nips/blob/master/09.md).
5. Kaplan, E. L. and Meier, P. Nonparametric estimation from incomplete observations. *Journal of the American Statistical Association*, 53(282), 457–481, 1958.
6. Cox, D. R. Regression models and life-tables. *Journal of the Royal Statistical Society: Series B*, 34(2), 187–220, 1972.
