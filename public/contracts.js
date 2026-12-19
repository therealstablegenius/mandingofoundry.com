import {Factory, Splitter, ZERO} from '/contract-sim.js'

const $ = id => document.getElementById(id)
const OZ = 'https://docs.openzeppelin.com/contracts/5.x/'

// Every function, in plain language. `code` points at the real source: [file, contract block, function].
const CONTRACTS = [
 {id: 'factory', name: 'NFTStudioFactory', role: 'The factory', file: 'NFTStudioFactory.sol',
  summary: 'Makes one contract per collection. It holds two blueprints, one ERC-721A and one ERC-1155, and stamps out a lightweight copy (a clone) for each order. It never holds art, tokens or money.',
  fns: [
   {sig: 'constructor(minter)', who: 'Whoever deploys it, once', does: 'Records the Foundry’s minting address and creates the two blueprints that every collection copies.', refuses: ['The minter is the zero address.'], code: ['NFTStudioFactory.sol', 'contract NFTStudioFactory', 'constructor']},
   {sig: 'deployCollection(order, multi, spec)', who: 'Only the factory’s minter', does: 'Clones a blueprint for one collection, makes the creator its owner and royalty receiver, sets the supply cap and royalty, and records it under the order number. Emits CollectionDeployed.', refuses: ['Anyone but the minter calls it.', 'The order number is zero or was already used.', 'Royalty is over 15%, or supply is not 1 to 10,000.', 'The creator is the zero address.'], code: ['NFTStudioFactory.sol', 'contract NFTStudioFactory', 'deployCollection']},
   {sig: 'collection(order) → address', who: 'Anyone (read only)', does: 'Looks up the collection contract made for an order number.', refuses: [], code: null}
  ]},
 {id: 'collection', name: 'Art721 / Art1155', role: 'Your collection', file: 'NFTStudioFactory.sol',
  summary: 'The contract that is your collection. You own it, royalties report to you, and every token is minted to your wallet. Art721 makes every token unique (ERC-721A, cheap to mint in batches). Art1155 uses ERC-1155 with exactly one copy per token ID.',
  fns: [
   {sig: 'batchMint(start, links[])', who: 'Only the current minter', does: 'Mints tokens numbered from start, each with a permanent metadata link, straight to the owner’s wallet. Up to 100 per call.', refuses: ['Anyone but the minter calls it.', 'Start isn’t the next unminted number.', 'Zero or more than 100 tokens, or past the supply cap.', 'A metadata link is empty.', 'Ownership was renounced, so there is nobody to mint to.'], code: ['NFTStudioFactory.sol', 'contract Art721', 'batchMint']},
   {sig: 'tokenURI(id) / uri(id)', who: 'Anyone (read only)', does: 'Returns a token’s metadata link. It is set once, at minting, and no function can change it.', refuses: ['ERC-721A only: the token hasn’t been minted. ERC-1155 returns an empty link instead.'], code: ['NFTStudioFactory.sol', 'contract Art721', 'tokenURI']},
   {sig: 'royaltyInfo(id, salePrice)', who: 'Anyone (marketplaces ask this)', does: 'Says who gets a royalty and how much on a sale. The same rate applies to every token and is fixed at creation. Marketplaces decide whether to pay it.', refuses: [], code: 'ERC-2981 from OpenZeppelin', link: OZ + 'api/token/common#ERC2981'},
   {sig: 'setMinter(address)', who: 'Only the owner', does: 'Changes who may mint. Set it to your own wallet to mint yourself and pay your own gas. Setting it to the zero address pauses minting until you change it back.', refuses: ['Anyone but the owner calls it.'], code: ['NFTStudioFactory.sol', 'abstract contract Creator', 'setMinter']},
   {sig: 'transferOwnership(address)', who: 'Only the owner', does: 'Hands the collection to a new owner, who then controls the minter and receives future mints. The royalty receiver does not change: it stays with the original creator.', refuses: ['Anyone but the owner calls it.', 'The new owner is the zero address.'], code: 'Ownable from OpenZeppelin', link: OZ + 'api/access#Ownable'},
   {sig: 'renounceOwnership()', who: 'Only the owner', does: 'Gives up ownership forever. Because tokens are minted to the owner, minting is locked for good afterwards. Existing tokens and royalties keep working.', refuses: ['Anyone but the owner calls it.'], code: 'Ownable from OpenZeppelin', link: OZ + 'api/access#Ownable'},
   {sig: 'owner, minter, cap, issued, allowlistRoot', who: 'Anyone (read only)', does: 'Public settings. allowlistRoot is stored with the collection but this version never checks it, so it doesn’t restrict anything.', refuses: [], code: ['NFTStudioFactory.sol', 'abstract contract Creator', 'setup']},
   {sig: 'Transfers and approvals', who: 'Token holders', does: 'The standard ERC-721A and ERC-1155 functions, so holders can send, sell or list tokens on any marketplace.', refuses: ['The usual standard rules, such as only the holder or an approved operator can move a token.'], code: 'ERC-721A and ERC-1155 standards', link: 'https://chiru-labs.github.io/ERC721A/'}
  ]},
 {id: 'payment', name: 'SaaSPaymentSplitter', role: 'Paying the Foundry', file: 'SaaSPaymentSplitter.sol',
  summary: 'Takes the Foundry’s service fee and nothing else. It never touches your NFT or your collection. Every setting is fixed when it is deployed. Payments are switched off for now.',
  fns: [
   {sig: 'constructor(treasury, mintingWallet, usdc, signer, share)', who: 'Whoever deploys it, once', does: 'Fixes forever where fees go, which wallet pays minting gas, the USDC token, the key that signs quotes, and the Foundry’s share (80% in the current setup).', refuses: ['The two payout wallets are missing or the same, USDC isn’t a contract, the signer is missing, or the share is over 100%.'], code: ['SaaSPaymentSplitter.sol', 'contract SaaSPaymentSplitter', 'constructor']},
   {sig: 'pay(order, token, amount, expiry, signature)', who: 'The payer named in a quote the Foundry signed', does: 'Pays one order exactly once, in ETH or USDC, splitting it: the Foundry’s share to its treasury, the rest to the wallet that pays the network fee for minting.', refuses: ['The order was already paid, has no number, has no amount, or the quote expired.', 'The signature isn’t the Foundry’s, or the quote was made for someone else or other terms.', 'ETH sent doesn’t match the quote, or a token other than USDC is used.'], code: ['SaaSPaymentSplitter.sol', 'contract SaaSPaymentSplitter', 'pay']},
   {sig: 'processedInvoices(order)', who: 'Anyone (read only)', does: 'Shows whether an order has been paid.', refuses: [], code: null}
  ]}
]

const sources = {}
async function source(file) { return sources[file] ??= fetch('/contracts/' + file).then(r => r.ok ? r.text() : '') }
// Pull one function out of the real .sol file by matching braces.
function extract(text, block, fn) {
  const b = text.indexOf(block); if (b < 0) return ''
  const key = fn === 'constructor' ? 'constructor(' : 'function ' + fn + '('
  const i = text.indexOf(key, b); if (i < 0) return ''
  const start = text.lastIndexOf('\n', i) + 1
  let depth = 0, seen = false, j = i
  for (; j < text.length; j++) { const ch = text[j]; if (ch === '{') { depth++; seen = true } else if (ch === '}') { depth--; if (seen && depth === 0) break } else if (ch === ';' && !seen) break }
  return text.slice(start, j + 1).trim()
}
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e }

function cards() {
  const root = $('cards')
  for (const c of CONTRACTS) {
    const s = el('section', 'panel ccard'); s.id = c.id
    s.append(el('p', 'kicker', c.role.toUpperCase()), el('h2', '', c.name), el('p', 'lead', c.summary))
    for (const f of c.fns) {
      const d = el('details', 'fn'), sum = el('summary')
      sum.append(el('code', '', f.sig), el('span', 'whotag', f.who)); d.append(sum, el('p', '', f.does))
      if (f.refuses.length) { d.append(el('p', 'rl', 'Refuses when')); const ul = el('ul'); for (const r of f.refuses) ul.append(el('li', '', r)); d.append(ul) }
      if (Array.isArray(f.code)) {
        const pre = el('pre', 'src'), btn = el('button', 'codebtn', 'Show the code'); btn.type = 'button'; pre.hidden = true
        btn.onclick = async () => { if (!pre.textContent) pre.textContent = extract(await source(f.code[0]), f.code[1], f.code[2]) || 'Source unavailable.'; pre.hidden = !pre.hidden; btn.textContent = pre.hidden ? 'Show the code' : 'Hide the code' }
        d.append(btn, pre)
      } else if (f.code) { const p = el('p', 'from'); const a = el('a', '', f.code + ' ↗'); a.href = f.link; a.target = '_blank'; a.rel = 'noreferrer'; p.append('Code: ', a); d.append(p) }
      s.append(d)
    }
    const a = el('a', 'full', 'Read the full ' + c.file + ' ↗'); a.href = '/contracts/' + c.file; a.target = '_blank'; s.append(a)
    root.append(s)
  }
}

// ---- Sandbox -----------------------------------------------------------------
const ADDR = {platform: '0xF0F0…F0un (Foundry minter)', creator: '0xC4EA…70R1 (you)', stranger: '0x5774…6E21 (a stranger)', zero: ZERO, treasury: '0x7EA5…0001 (Foundry treasury)', relayer: '0x6A55…0002 (minting gas wallet)', signer: '0x516E…0003 (Foundry quote key)', usdc: '0x0005…USDC'}
const NAME = a => Object.keys(ADDR).find(k => ADDR[k] === a)
const LABEL = {platform: 'the Foundry minter', creator: 'you', stranger: 'a stranger', zero: 'nobody (zero address)'}
let who = 'platform', F, S, C, quote, clock, order = 1000
// Subject and verb that agree: “You mint”, “A stranger mints”.
const SUBJ = {platform: 'The Foundry minter', creator: 'You', stranger: 'A stranger'}
const says = (one, many) => SUBJ[who] + ' ' + (who === 'creator' ? one : many)
const whom = t => t === who ? (who === 'creator' ? 'yourself' : 'themselves') : LABEL[t]
function reset() {
  order = 1000; F = new Factory(ADDR.platform); S = new Splitter(ADDR.treasury, ADDR.relayer, ADDR.usdc, ADDR.signer, 8000); C = null; quote = null; clock = 1_000_000
  $('log').replaceChildren(); note('ok', 'Fresh sandbox. The factory is deployed with the Foundry as minter. Act as the Foundry minter and create a collection.'); state()
}
function note(kind, text, detail) { const li = el('li', kind); li.append(el('b', '', kind === 'ok' ? '✓ ' : kind === 'no' ? '✕ Refused · ' : '')); li.append(text); if (detail) li.append(el('small', '', detail)); $('log').prepend(li) }
function row(k, v) { const d = el('div', 'kv'); d.append(el('span', '', k), el('b', '', v)); return d }
function state() {
  const box = $('state'); box.replaceChildren()
  if (!C) { box.append(row('Collection', 'Not created yet')) } else {
    box.append(row('Standard', C.kind), row('Owner', LABEL[NAME(C.owner)] || C.owner), row('Minter', LABEL[NAME(C.minter)] || C.minter), row('Minted', C.issued + ' of ' + C.cap), row('Royalty', C.royaltyBps / 100 + '% to ' + LABEL[NAME(C.royaltyReceiver)]))
    if (C.issued) box.append(row('Tokens', [...C.urls.keys()].map(i => '#' + i).join(' ')))
  }
  const paid = S.paid[ADDR.treasury]
  box.append(row('Fees paid', paid ? paid + ' wei to the Foundry · ' + S.paid[ADDR.relayer] + ' wei to the minting wallet' : 'None'))
  $('start').value = C ? C.issued + 1 : 1
}
function run(label, fn) {
  try { const out = fn(); note('ok', label + (out ? ' · ' + out : '')) }
  catch (e) { if (!e.code) throw e; note('no', label, e.message + (e.code !== 'require' ? ' (' + e.code + ')' : '')) }
  state()
}
const num = id => Number($(id).value)
const acts = {
  create: () => run(says('create', 'creates') + ' a collection', () => { const multi = $('kind').value === '1' ; C = F.deployCollection(ADDR[who], num('invoice'), multi, {name: 'Sandbox', symbol: 'SBX', creator: ADDR.creator, royalty: Math.round(num('royalty') * 100), supply: num('supply'), root: 0n}); $('invoice').value = num('invoice') + 1; return C.kind + ', owned by you' }),
  mint: () => { if (!C) return note('no', 'Mint', 'Create a collection first.'); const n = num('count'), s = num('start'); run(says('mint', 'mints') + ' ' + n + ' from #' + s, () => { C.batchMint(ADDR[who], s, Array.from({length: n}, (_, i) => 'ipfs://bafy…/' + (s + i) + '.json')); return 'to ' + LABEL[NAME(C.owner)] }) },
  meta: () => { if (!C) return note('no', 'Read metadata', 'Create a collection first.'); const id = num('tokenid'); run('Read token #' + id, () => { const u = C.kind === 'ERC-1155' ? C.uri(id) : C.tokenURI(id); return u || 'empty link (ERC-1155 returns empty for unminted IDs)' }) },
  royalty: () => { if (!C) return note('no', 'Royalty', 'Create a collection first.'); run('Royalty on a ' + num('price') + ' sale', () => { const [to, amt] = C.royaltyInfo(num('tokenid'), num('price')); return amt + ' to ' + LABEL[NAME(to)] }) },
  setminter: () => { if (!C) return note('no', 'Change minter', 'Create a collection first.'); const t = $('target').value; run(says('make', 'makes') + ' ' + whom(t) + ' the minter', () => { C.setMinter(ADDR[who], ADDR[t]); return t === 'zero' ? 'minting is paused until the owner sets a minter again' : '' }) },
  transfer: () => { if (!C) return note('no', 'Transfer', 'Create a collection first.'); const t = $('target').value; run(says('transfer', 'transfers') + ' ownership to ' + whom(t), () => { C.transferOwnership(ADDR[who], ADDR[t]); return 'royalties still go to the original creator' }) },
  renounce: () => { if (!C) return note('no', 'Renounce', 'Create a collection first.'); run(says('renounce', 'renounces') + ' ownership', () => { C.renounceOwnership(ADDR[who]); return 'nobody owns it now, so minting is locked for good' }) },
  quote: () => { const p = $('payer').value, kind = $('expiry').value, n = ++order; quote = {n, payer: ADDR[p], amount: BigInt(num('amount')), expiry: kind === 'expired' ? clock - 60 : clock + 3600}; quote.sig = Splitter.quote(kind === 'forged' ? ADDR.stranger : ADDR.signer, n, quote.payer, ZERO, quote.amount, quote.expiry); note('ok', (kind === 'forged' ? 'A fake quote' : 'The Foundry signs a quote') + ' for ' + LABEL[p] + ': ' + quote.amount + ' wei, order ' + n + (kind === 'expired' ? ', already expired' : '')) },
  pay: () => { if (!quote) return note('no', 'Pay', 'Get a signed quote first.'); run(says('pay', 'pays') + ' ' + num('send') + ' wei on order ' + quote.n, () => { const r = S.pay(ADDR[who], quote.n, ZERO, quote.amount, quote.expiry, quote.sig, BigInt(num('send')), clock); return r.treasuryShare + ' to the Foundry, ' + r.relayerShare + ' to the minting wallet' }) }
}
document.querySelectorAll('[data-who]').forEach(b => b.onclick = () => { who = b.dataset.who; document.querySelectorAll('[data-who]').forEach(x => x.setAttribute('aria-pressed', x === b)) })
document.querySelectorAll('[data-act]').forEach(b => b.onclick = () => acts[b.dataset.act]())
$('reset').onclick = reset
cards(); reset()
