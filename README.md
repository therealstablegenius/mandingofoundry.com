# Mandingo Foundry

Howard Rice Media’s standalone NFT creation studio. Prepare one original image, a collection of weighted PNG layers, or a music NFT from a song and cover art. The studio works independently of AfroLedger. The wallet panel links to AfroLedger’s wallet guide and creation page. Only paste a public receiving address.

## Run the export studio

Use Node 24 with npm on a machine with disk space for originals, rendered images and archives.

```sh
cd engine
npm ci
npm run build
npm test
npm start
```

Open [the studio](http://127.0.0.1:3000/studio.html). Choose **Try sample art**, **Use demo address**, confirm permissions for the sample, then **Review order** and **Generate files**. Open **My orders** to retrieve the CAR, provenance PDF, JSON manifest, Merkle proofs and first token. Access is linked to a browser cookie. Local export uses no credentials, payment or live chain. Install from a supported browser. Drafts use IndexedDB on the current device. The service worker caches the shell. Generation, history and payment require the server.

For a collection choose **Trait collection**, download the sample ZIP, select it and request four items. For real collections use folders such as `01_Background/Gold#5.png` and `02_Eyes/Brown#50.png`. Numbers after # are relative weights. Use equal-size static PNGs. Reuse the same seed, inputs, dependency versions and runtime for reproducible results. The browser previews the first combination for small archives. The Node service accepts ZIPs up to 500 MiB with 512 MiB expanded, 32 MiB per layer, up to 32 layers, 1,024 PNGs and 16,777,216 pixels per image. Run untrusted jobs in a resource-limited sandbox before offering this to the public. Some operations buffer the input in memory. Disk usage depends on supply and resolution.

## Processing

The server uses a single local worker, SQLite WAL, per-session history, staged originals, and replayable event streams. Keep one process per database. Jobs resume from the queue on restart. Failed jobs require operator review. Back up the entire private engine/state folder. Protect the session cookie. No public multi-user account recovery is provided.

Sharp composites the ordered layers. The engine checks trait DNA and exact PNG duplicates, prepares CIDv1 links and writes one UnixFS CAR containing images and JSON. The allowlist is excluded from the CAR. PDF and JSON identify files and declared authorship only. The proof does not certify originality or transfer intellectual property. A declared license is a preference.

## Payment and contract code

Checkout is disabled by default. The independent Node service includes Stripe Checkout, raw signed webhooks at /webhooks/stripe, and EIP-712 native ETH and USDC invoices. Card and USDC quotes are $19 for a single item or $19 plus $0.05 per item above a supply of one, applied to all items in that collection. Native quotes are fixed separately. Polygon native checkout is disabled. A unique invoice and payment reference protect queue insertion. Unpaid staged files expire after 24 hours. A payment completed near expiry, late webhook or interrupted wallet return may require operator reconciliation before any retry.

The factory uses creator-owned ERC-721A and ERC-1155 clones. The ERC-1155 path creates one unit per ID. ERC-2981 reports a creator royalty. The payment splitter accepts signed invoices, with a configurable treasury fraction at deployment. The server expects 8000 basis points. USDC sent to a relayer remains USDC. Budget native network gas separately. The sender journals signed transactions and attempts bounded 15% replacements after 30 seconds. Two confirmations are a policy threshold. Reconcile reorgs, stuck transactions and failed jobs manually.

## Release boundaries

This is a development build. The private hosted preview uses separate authenticated order intake with a 10 MiB limit. The Node export and contract engine runs separately. For integration testing inspect engine/.env.example, engine/payments.mjs and engine/sender.mjs. The live code paths require PAYMENTS=configured and ENABLE_SIGNING=YES, HTTPS, a protected signing service, chain-specific deployed contracts, RPC, a per-transaction ceiling and a CAR import endpoint accepting a raw CAR and returning a JSON cid. Validate the returned root and independently check retrieval before a public release. The supplied environment file contains no credentials. Never put keys into public scripts. Do not enable payments on this build without independent audit, test-network validation, operator authentication, quotas, isolation, signed webhook testing, reconciliation, refund handling and a retention policy.

Local tests cover 10,000 unique seeded combinations, four PNGs, deterministic CAR roots, CID mismatch handling, SQLite replay, signed native payments, both clone types, mint caps and royalty queries. No live network or provider certification is implied. Arweave, media transcoding, passkey accounts, sponsored claims, explorer verification, plagiarism screening, enforceable license terms, automated takedowns, collectible storefronts, token gates, reveals and collaborator payouts remain planned.

## Music NFTs

In browser mode, **Music** takes one MP3, WAV, FLAC, OGG or M4A file up to 50 MB plus optional PNG, JPG or WebP cover art (the gold HRM emblem is used if none is added). The export holds `1.<ext>`, `1-cover.<ext>`, `1.json` and `proof.json`. In the metadata, `image` is the cover's IPFS address and `animation_url` is the track's, both also listed with their MIME types under `properties.files`, alongside the audio's SHA-256. Artist, optional genre and BPM, duration and format become attributes. File types are checked by their bytes. The Node engine and contracts do not handle music yet.

## Contract Explorer

`/contracts.html` explains every function of `NFTStudioFactory`, `Art721`/`Art1155` and `SaaSPaymentSplitter` in plain language (who can call it, what it does, when it refuses) and shows the real source from `public/contracts/`. Its sandbox runs `public/contract-sim.js`, a line-by-line model of the contracts. `npm run check:contracts` in `engine` compiles the contracts, replays 64 scenarios on both the model and the bytecode in Ganache, requires identical outcomes, and fails if `public/contracts/*.sol` drift from `engine/*.sol`.

## Contract Decoder

`/decoder.html` explains any contract on Base, free. Paste an address, or upload `.sol` files or a Solidity standard-JSON input, which are read in the browser and never uploaded.

- **Verified contracts:** the Worker (`decoder-api.mjs`, `GET /api/decode/source`) gets the source from Sourcify, falling back to Blockscout. It follows EIP-1967 and EIP-1167 proxies to their logic contract and reads `owner()` from Base. `public/decoder/analyze.js` explains each function: who can call it, what it does, what makes it refuse. It flags upgradeability, uncapped minting, block lists, trading switches, fee changes, pausing and fund withdrawals.
- **Unverified contracts:** the Worker reads the bytecode instead. It skips the CBOR metadata, keeps only PUSH4 selectors in the dispatcher's compare (`PUSH4 [DUP] EQ`), names them from a built-in table and the Sourcify signature database (cached a day), and flags DELEGATECALL and SELFDESTRUCT.
- **Plain-words summary:** `POST /api/decode/summary` asks Workers AI (`AI` binding) for a short summary from the decoded facts. A proof gate withholds it if it names a function that isn't in the contract, links anywhere, or gives a verdict or advice.
- **Report:** `public/decoder/report.js` builds the email and download copies, and both carry the Howard Rice Media ad. Until email sending is on, **Email me this report** opens the customer's mail app with the report written in. `POST /api/decode/email` sends it from the Foundry once the Worker has a `send_email` binding named `EMAIL`, a `TURNSTILE_SECRET`, and optionally `EMAIL_FROM`. Sending to any address needs Workers Paid and the domain onboarded in Email Service.

## Ask Ezmerelda

The studio's **Ask Ezmerelda** tab answers questions about NFTs and the studio through `/api/ezmerelda` on the Worker. Answers come from a 123-entry knowledge base, with an optional Ollama model behind a citation proof gate. She cannot mint, pay or sign. See [ezmerelda/README.md](ezmerelda/README.md).

## Cloudflare and AWS

[Mandingo Foundry](https://mandingofoundry.com) runs the Cloudflare Worker on the main branch. In browser mode it generates ZIP and CAR exports locally, with a 10 MiB input limit and a 64 MB rendered artwork limit. No account or payment is needed for this mode. Use the standalone engine for larger jobs. See [AWS deployment instructions](aws/README.md) for the container, secret configuration and CloudFormation stack.

Run `npm run scale` in engine to reproduce the 10,000-item test using four 4×4 pixel layers with ten variations per layer. The test exercises item count and uniqueness independently of large-image performance. It writes files under build/scale.
