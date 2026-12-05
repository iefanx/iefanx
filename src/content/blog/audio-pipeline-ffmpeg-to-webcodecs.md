---
title: 'Compress, encrypt, upload: a browser audio pipeline'
description: 'How Fanfares processes podcasts, music, and audiobooks entirely in the browser, and why we replaced a 31 MB FFmpeg build with WebCodecs.'
pubDate: '2026-12-05'
topics: ['Web Platform', 'Audio', 'Encryption']
kind: 'note'
status: 'Case study'
project: 'fanfares'
---

## The job

A creator publishing an audiobook on Fanfares might upload twenty chapters, each hundreds of megabytes, some of them paid. Before any of that reaches storage, three things have to happen:

1. **Compress** each file to a consistent, streamable format.
2. **Encrypt** the paid tracks, so the server stores only ciphertext.
3. **Upload** the results reliably, even over a flaky connection.

All three happen in the creator's browser. The server never sees unencrypted paid audio, which is the point. But it means the browser is doing work usually done by a media server. This note follows how that pipeline evolved over about a year and what each version taught us.

## Version 1: FFmpeg in WebAssembly

The first pipeline used FFmpeg compiled to WebAssembly (ffmpeg.wasm) [1]. It is the obvious choice: FFmpeg reads nearly every format, and running it in the browser means no media server.

Getting it production-ready took work. The build had to load differently in development and production. Long audiobooks needed several files processed concurrently with honest per-file progress. Users needed protection against navigating away mid-conversion and losing their work.

It worked, but the costs added up:

- **Size.** The FFmpeg core was about 31 MB of WebAssembly. Every creator downloaded it before they could publish anything, and we needed fallback hosting for when the primary copy failed to load.
- **Memory.** ffmpeg.wasm works on an in-memory file system. Large files meant large copies in memory.
- **Speed.** Everything runs in software. The browser often has hardware media encoders that FFmpeg in WebAssembly cannot use.

## Making large files survive

Before replacing FFmpeg, we fixed the upload side, because large files were failing for reasons unrelated to compression.

**Chunk encrypted files.** A single 800 MB upload is fragile. One dropped connection and it starts over, and some platforms time out long requests. Large encrypted files are now split into chunks, uploaded separately, and reassembled when played. The Nostr event that publishes the content lists the chunks. The maximum audio size went up to 1 GB.

**Move heavy work off the page.** Hashing and encrypting hundreds of megabytes on the main thread freezes the interface. That work moved to a Web Worker, so the page stays responsive and can show progress for each stage.

**Encrypt with the platform's own crypto.** Paid tracks are encrypted with AES-256-GCM through the Web Crypto API [2], in that worker. Each encryption uses a fresh random 12-byte nonce, stored at the start of the ciphertext. GCM is authenticated, so a tampered or truncated file fails to decrypt instead of producing noise.

**Retry chunks, not files.** Chunk uploads moved to `fetch` with retries per chunk, so a failure costs one chunk, not the whole upload.

**Skip work that is already done.** If a file is already in a suitable codec, re-encoding it only costs time and quality. The pipeline probes the input and copies it through when it can, and shows which files were skipped.

## Version 2: WebCodecs

The second pipeline replaced ffmpeg.wasm with MediaBunny [3], a TypeScript media toolkit built on the browser's WebCodecs API [4]. WebCodecs gives JavaScript direct access to the browser's own audio and video encoders and decoders, including hardware ones where available.

The core of the new compressor is short. It reads any supported input, converts the primary audio track to AAC at 128 kbps, and writes a raw ADTS stream. That is a good balance of size and quality for both speech and music. Encoders for formats the browser lacks, such as AAC and AC-3 on some platforms, are registered as small add-on packages.

The change removed about 6,700 lines, mostly the vendored FFmpeg core, and added about 700. In practice:

- **No 31 MB download** before a creator can publish.
- **No fallback hosting** for the WebAssembly core.
- **Native encoders** do the work wherever the browser has them.
- **Simpler cancellation and progress.** Conversion reports progress as a number from 0 to 1, and queued jobs can be cancelled cleanly.

## Small details that mattered

**Report the type you produced, not the type the filename suggests.** After the switch, previews were published with a MIME type of `audio/mp4`, because the type was guessed from the `.aac` extension. The bytes were raw ADTS, `audio/aac`, and a player that trusts the declared type can refuse the file. The fix takes the type from the processed file, not its name.

**Repair metadata from the output.** Durations calculated before transcoding can be wrong afterwards. The edit flow now re-reads duration from the processed audio and repairs it.

## Lessons

- **Use the platform first.** WebAssembly ports of native tools are a great way to start. When the browser grows a native API for the same job, moving to it usually wins on size, speed, and simplicity.
- **Treat large files as a separate problem.** Chunking, workers, and per-chunk retries fixed more failed uploads than any change to the codec.
- **Client-side encryption makes the client the media server.** If the server must never see plaintext, every step before encryption has to be fast and reliable in a browser tab.

## References

1. ffmpeg.wasm contributors. [ffmpeg.wasm: FFmpeg for browser, powered by WebAssembly](https://github.com/ffmpegwasm/ffmpeg.wasm).
2. W3C. [Web Cryptography Level 2](https://www.w3.org/TR/webcrypto-2/), AES-GCM.
3. MediaBunny contributors. [MediaBunny](https://mediabunny.dev/).
4. W3C. [WebCodecs](https://www.w3.org/TR/webcodecs/).
