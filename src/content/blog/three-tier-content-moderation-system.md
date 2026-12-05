---
title: 'Moderating uploads you are about to encrypt'
description: 'Hash matching, cloud classifiers, and on-device models compared for a platform that encrypts media before storage, with notes from shipping local image screening.'
pubDate: '2025-11-10'
updatedDate: '2026-12-05'
topics: ['Privacy', 'On-Device AI', 'Content Moderation']
kind: 'note'
status: 'Technical note'
---

## Why encryption changes moderation

Most moderation systems assume the platform can see what it stores. A service that encrypts paid media in the browser before upload cannot. Once a file is encrypted, the server holds bytes it cannot inspect. Whatever screening happens has to happen before encryption, which in practice means on the uploader's device.

That constraint shapes the options. This note compares three approaches for that setting and then describes what shipping the third one at Fanfares taught me.

## 1. Hash matching

Hash matching computes a fingerprint of an image and compares it with a list of fingerprints of known illegal material. Cryptographic hashes such as SHA-256 match only identical files. Perceptual hashes such as Microsoft's PhotoDNA are designed to survive resizing and recompression [1].

**Strengths.** Matching is cheap. It is the established method for known child sexual abuse material, and hash lists are maintained by organizations whose job that is.

**Limits.** It only finds what is already on a list. New material passes. Perceptual hashes also have adversarial weaknesses: researchers showed that Apple's NeuralHash could be made to produce collisions and to miss altered images [2]. And the best hash lists are not freely available to small platforms.

For a content-addressed store, there is a cheaper cousin: keep a list of SHA-256 hashes of files you have already removed, and refuse the same bytes if they are uploaded again.

## 2. Cloud classifiers

Cloud services classify images for nudity, violence, and similar categories. They are accurate and cover many categories.

For an encrypting platform they defeat the point. Every image has to be sent in plaintext to a third party before it is encrypted. That adds cost per image, latency on every upload, and a dependency on a provider's policies. For a privacy-first product, that trade is hard to justify.

## 3. On-device classification

A small image classifier can run in the browser. NSFWJS, built on TensorFlow.js, scores an image against five classes: Drawing, Hentai, Neutral, Porn, and Sexy [3]. The model is downloaded once and runs locally, so the image never leaves the device for screening.

**Strengths.** No plaintext leaves the device. There is no per-image cost. It catches new material, not only known files.

**Limits.** It runs on the uploader's machine, so a determined uploader can bypass it. It is a guard against mistakes and casual misuse, not a security boundary. Its classes are broad visual categories, not your content policy. And it costs CPU time on the device doing the upload.

## What shipping it taught me

At Fanfares, uploads are screened locally with NSFWJS before they are encrypted and stored. Three lessons from that work:

**Keep it off the main thread.** The first version ran the model on the page itself, so scoring an image competed with the editor for the same thread. Moving inference into a Web Worker, with the model loaded once per worker, keeps the editor responsive. Older browsers cannot decode images inside a worker, so for them the page shrinks the image to the model's input size and sends the raw pixels instead.

**A class score is not a policy.** The "Sexy" class covers swimwear and fitness photos as well as the sexualized nudity a policy might ban. The rule that shipped blocks an image when Porn, Sexy, or Hentai reaches 30 percent. When the screening code was moved to a worker, it was tempting to loosen that rule at the same time to reduce false positives. We deliberately did not. Changing the threshold is a policy decision and deserves its own change, with calibration data from real uploads, not a ride-along in a performance fix.

**Keep the scores.** The client keeps all five scores with each result, not just pass or fail. That is what makes calibration possible later.

## A layered design

For an encrypting platform, the pieces fit together like this:

1. **On the device, before encryption:** a local classifier blocks or warns, with thresholds treated as policy.
2. **On the server, on the bytes:** a blocklist of hashes of removed files refuses re-uploads of the same file, even though the server cannot see inside it.
3. **After publication:** a reporting path and a way to withdraw a file from public access while preserving it for investigators.

None of these layers is enough alone. Together they give a platform that cannot see its users' content a reasonable way to keep the worst of it off its servers.

## References

1. Microsoft. [PhotoDNA](https://www.microsoft.com/en-us/photodna).
2. Struppek, L., Hintersdorf, D., Neider, D. and Kersting, K. [Learning to Break Deep Perceptual Hashing: The Use Case of NeuralHash](https://arxiv.org/abs/2111.06628). ACM FAccT, 2022.
3. Infinite Red. [NSFWJS: client-side indecent content checking](https://github.com/infinitered/nsfwjs).
