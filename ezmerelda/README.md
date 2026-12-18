# Ezmerelda in Mandingo Foundry

Ezmerelda answers questions in the studio (the **Ask Ezmerelda** tab). She cannot mint, pay, sign or change anything. She runs on the AXIOM0 → Ollama → Ezmerelda pattern, minus the Raspberry Pi 5:

1. **Retrieve.** The Worker finds the closest numbered entries (K1…K116) in `kb.mjs`.
2. **Propose.** If an Ollama server is configured, the model answers from those excerpts only and cites them, like `[K12]`.
3. **Dispose.** A deterministic proof gate rejects any answer with no citation, or a citation to an excerpt it was not given. A rejected answer, or an unreachable server, falls back to the knowledge-base entry itself. There is no cloud model fallback.
4. **Record.** Each answer gets a SHA-256 receipt over the knowledge-base version, question, mode, citations and answer. Workers Logs keep the receipt and citations, not the question text.

An input gate runs first: a message that looks like a private key or recovery phrase is refused and never searched, logged or forwarded.

## Training data

| File | Pairs | Content |
|---|---|---|
| `data/nft-fundamentals.jsonl` | 50 | NFT basics, standards, storage, royalties, markets |
| `data/platform-architecture-1.jsonl` | 17 | Payments, splitters, nonce handling, Solidity safety |
| `data/platform-architecture-2.jsonl` | 33 | Deployment, security, PWA, ticketing, Ollama |
| `data/mandingo-studio.jsonl` | 16 | What this studio does today, including music NFTs |

One answer was corrected on import: Stripe signs `timestamp + "." + rawBody`, and the timestamp tolerance check is what stops replays.

After editing any data file run:

```sh
node ezmerelda/build-kb.mjs
```

That regenerates `kb.mjs` (what the website searches) and `ezmerelda-nft.jsonl` (all pairs in chat format, for fine-tuning). Commit both.

## Today vs. with Ollama

With no Ollama server set, Ezmerelda answers from the knowledge base directly. Answers are the vetted text, word for word. That is what runs on mandingofoundry.com now.

To let the model write answers, run Ollama on a desktop or server (not a Pi 5) and expose it over HTTPS, for example through a Cloudflare Tunnel protected by an Access service token:

```sh
ollama create ezmerelda -f ezmerelda/Modelfile
cloudflared tunnel --url http://localhost:11434   # or a named tunnel with Access in front
```

Then set these on the `mandingofoundry-com` Worker (Settings → Variables and Secrets):

| Name | Value |
|---|---|
| `OLLAMA_URL` | HTTPS address of the tunnel (required; plain HTTP is ignored) |
| `OLLAMA_MODEL` | `ezmerelda` (default) |
| `OLLAMA_ACCESS_ID`, `OLLAMA_ACCESS_SECRET` | Cloudflare Access service token, as secrets |
| `OLLAMA_TOKEN` | Optional bearer token if your proxy uses one |

Ollama has no login of its own. Never expose port 11434 to the internet without Access or another auth layer in front. Consider a Workers rate-limiting rule on `/api/ezmerelda` before announcing it.

## Fine-tuning (optional, needs a GPU)

The Modelfile prompt plus retrieval works without training. To bake the style in, train a LoRA on `ezmerelda-nft.jsonl` with Unsloth or Axolotl, export a GGUF adapter, uncomment the `ADAPTER` line in the Modelfile and run `ollama create` again. 112 pairs is a small set: keep retrieval and the proof gate on, because a fine-tune alone will still make things up.

## Voice

Ezmerelda speaks with the browser's built-in speech service, tuned to match her on therealhowardrice.cricket: a female English voice where the device has one, rate 0.96, pitch 1.12. She reads her greeting and each answer aloud (citation tags stripped), every answer has a **Hear it** button, and the speaker icon in her panel turns her voice on or off. That choice is remembered on the device. Where the browser supports speech recognition (Chrome, Edge, Safari), a microphone button lets people ask out loud. That uses the browser's own speech service, which may send audio to its provider, and the panel says so. Nothing is spoken through or stored by the Worker.
