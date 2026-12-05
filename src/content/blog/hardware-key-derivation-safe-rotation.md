---
title: 'Deriving content keys from hardware, and rotating everything else'
description: 'How to use a hardware device as a stable root for content keys, so the keys people actually handle can be rotated without re-encrypting old content.'
pubDate: '2025-11-07'
updatedDate: '2026-12-05'
topics: ['Hardware Security', 'Cryptography', 'Key Management']
kind: 'note'
status: 'Technical note'
---

## The problem

Encrypted content outlives the keys around it. A password gets reused, a backup file leaks, a laptop is stolen. When that happens you want to rotate the exposed secret. But if that secret is the one every content key was derived from, rotating it either breaks access to everything encrypted before, or forces you to decrypt and re-encrypt all of it.

The way out is to separate two jobs that are often given to one key:

- A **root** that content keys are derived from. It should never change and never leave protected hardware.
- A **wrapping key** that people and services handle day to day. It should be cheap to rotate.

This note describes that split using a hardware device as the root, the choices that make it safe, and the ways it can go wrong.

## Derive content keys from the device, not from a password

For each piece of content, derive a content encryption key (CEK) from something only the device can produce, bound to that content's identifier:

```text
secret = device_operation("cek-v1" || content_id)
CEK    = HKDF-SHA256(ikm = secret, salt = content_id, info = "cek-v1", L = 32)
```

HKDF (RFC 5869) turns the device output into a uniformly random 256-bit key and gives domain separation through `info` [1]. The content itself is encrypted with an authenticated cipher such as AES-256-GCM, with a fresh random 96-bit nonce per encryption [2].

The device secret never leaves the hardware. Anyone who wants a CEK has to ask the device, which means asking the person holding it.

## Which device operation to use

The safety of the whole design depends on what `device_operation` is.

**Best: a keyed PRF.** Many security keys support the CTAP2 `hmac-secret` extension, exposed in browsers as the WebAuthn `prf` extension [3][4]. The device computes an HMAC with a key it never exports, over input you choose. The output is secret, deterministic, and made for exactly this purpose. If your hardware offers it, use it.

**Acceptable: ECDH.** If the device can do X25519 or secp256k1 key agreement, compute a shared secret with a fixed public point per content item and feed that to HKDF. The output is secret as long as the device key is.

**Use with care: a signature.** Some devices can only sign. You can feed a signature into HKDF, but two conditions must hold:

1. **The signature must be deterministic.** Ed25519 is deterministic by design [5]. ECDSA is deterministic only with RFC 6979 nonces [6]. BIP-340 Schnorr signatures recommend fresh auxiliary randomness, so the same message can produce different signatures and a different key each time [7]. Check before you build on it.
2. **The signature must stay secret.** Signatures are normally public. If the device will sign `"cek-v1" || content_id` for any application that asks, then any application can get the key. Use a dedicated key or derivation path for this purpose, a message prefix no other protocol uses, and never publish these signatures.

## Rotation becomes routine

With CEKs derived from the device, the secret people actually handle can be a wrapping key (KEK). It encrypts copies of CEKs so content can be opened without the device present, for example on a server that streams to paying customers.

When a KEK is exposed:

1. Generate a new KEK.
2. Ask the device to re-derive each CEK, or unwrap it with the old KEK.
3. Wrap each CEK under the new KEK and record the new key identifier.
4. Keep both wrapped copies for a transition period, then delete the old ones.

The ciphertext never changes, because the CEK never changes. This is the important property: rotation costs one small wrap per item, not a full re-encryption.

## Record how every key was made

Store a small envelope next to each item:

```text
version, content_id, derivation = "prf-hmac-sha256+hkdf",
device_key_id, kek_id, wrapped_cek, nonce
```

Bind `content_id` and `version` into the cipher's associated data, so an envelope cannot be moved onto other content. With the derivation method written down, you can change algorithms later without guessing how old items were made.

## What this does not fix

- **Losing the device loses the root.** Either keep a backup root (a second device enrolled at setup, or a split backup using Shamir's secret sharing), or accept that wrapped copies are the only way back in.
- **A compromised device compromises everything** derived from it. Rotating a KEK does nothing here. The only remedy is to re-encrypt content under a new root.
- **Rotation does not revoke access to keys already handed out.** Anyone who received a CEK can still use it. Revoking access means re-encrypting.

## Summary

Make the hardware the stable root, derive content keys from it with a keyed PRF where possible, and give the rotatable job to a separate wrapping key. Then rotating a leaked secret becomes an operation you can run on a Tuesday afternoon, not a migration.

I later applied a version of this idea, keeping old content readable through key changes, to [time-based keyset selection](/blog/key-rotation-versioned-derivation/), and wrote up the open questions as a [research proposal](/blog/key-lifecycle-for-encrypted-content/).

## References

1. Krawczyk, H. and Eronen, P. [RFC 5869: HMAC-based Extract-and-Expand Key Derivation Function (HKDF)](https://www.rfc-editor.org/rfc/rfc5869), 2010.
2. Dworkin, M. [NIST SP 800-38D: Recommendation for Block Cipher Modes of Operation: Galois/Counter Mode (GCM) and GMAC](https://csrc.nist.gov/pubs/sp/800/38/d/final), 2007.
3. FIDO Alliance. [Client to Authenticator Protocol (CTAP) 2.1](https://fidoalliance.org/specs/fido-v2.1-ps-20210615/fido-client-to-authenticator-protocol-v2.1-ps-20210615.html), `hmac-secret` extension.
4. W3C. [Web Authentication Level 3](https://www.w3.org/TR/webauthn-3/), pseudo-random function (`prf`) extension.
5. Josefsson, S. and Liusvaara, I. [RFC 8032: Edwards-Curve Digital Signature Algorithm (EdDSA)](https://www.rfc-editor.org/rfc/rfc8032), 2017.
6. Pornin, T. [RFC 6979: Deterministic Usage of DSA and ECDSA](https://www.rfc-editor.org/rfc/rfc6979), 2013.
7. Wuille, P., Nick, J. and Ruffing, T. [BIP-340: Schnorr Signatures for secp256k1](https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki), 2020.
