// Mandingo Foundry contract simulator.
// A line-by-line model of engine/NFTStudioFactory.sol and engine/SaaSPaymentSplitter.sol for the
// Contract Explorer. It runs in the browser with no blockchain. engine/sim-check.mjs replays the
// same scenarios on the compiled contracts in a local EVM and fails if any outcome differs.

export const ZERO = '0x0000000000000000000000000000000000000000'

export class Revert extends Error {
  constructor(code, plain) { super(plain); this.code = code }
}
const need = (ok, code, plain) => { if (!ok) throw new Revert(code, plain) }

export class Factory {
  constructor(minter) {
    need(minter !== ZERO, 'require', 'The factory needs a nonzero minter address.')
    this.minter = minter
    this.collections = new Map()
    this.events = []
  }
  // deployCollection(bytes32 invoice, bool multi, Spec s): only the minter, once per invoice.
  deployCollection(caller, invoice, multi, s) {
    need(caller === this.minter, 'require', 'Only the factory’s minter can create collections.')
    need(invoice !== 0n && invoice !== 0, 'require', 'The order number (invoice) can’t be zero.')
    need(!this.collections.has(String(invoice)), 'require', 'A collection already exists for this order.')
    const c = multi ? new Art1155() : new Art721()
    c.initialize(s, this.minter)
    this.collections.set(String(invoice), c)
    this.events.push({event: 'CollectionDeployed', invoice: String(invoice), creator: s.creator})
    return c
  }
}

class Creator {
  // setup(): royalty ≤ 15%, supply 1–10,000, nonzero minter; owner and royalty receiver are the creator.
  setup(s, m) {
    need(s.royalty <= 1500 && s.supply > 0 && s.supply <= 10000 && m !== ZERO, 'require',
      'Royalty must be 15% or less, supply 1 to 10,000, and the minter nonzero.')
    need(s.creator !== ZERO, 'OwnableInvalidOwner', 'The creator (owner) can’t be the zero address.')
    this.owner = s.creator
    this.royaltyReceiver = s.creator
    this.royaltyBps = s.royalty
    this.cap = s.supply
    this.minter = m
    this.allowlistRoot = s.root
    this.issued = 0
    this.name = s.name
    this.symbol = s.symbol
    this.urls = new Map()
  }
  onlyOwner(caller) { need(caller === this.owner, 'OwnableUnauthorizedAccount', 'Only the collection’s owner can do this.') }
  setMinter(caller, m) { this.onlyOwner(caller); this.minter = m }
  transferOwnership(caller, next) {
    this.onlyOwner(caller)
    need(next !== ZERO, 'OwnableInvalidOwner', 'Ownership can’t be handed to the zero address.')
    this.owner = next
  }
  renounceOwnership(caller) { this.onlyOwner(caller); this.owner = ZERO }
  // reserve(start, n): only the minter, next number in order, 1–100 at a time, never past the cap.
  reserve(caller, start, n) {
    need(caller === this.minter && start === this.issued + 1 && n > 0 && n <= 100 && this.issued + n <= this.cap, 'require',
      'Only the minter can mint, starting at the next number, 1 to 100 at a time, within the supply cap.')
    this.issued += n
  }
  // royaltyInfo(tokenId, salePrice): the same default royalty for every token.
  royaltyInfo(id, price) { return [this.royaltyReceiver, BigInt(price) * BigInt(this.royaltyBps) / 10000n] }
}

export class Art721 extends Creator {
  constructor() { super(); this.kind = 'ERC-721A'; this.holders = new Map() }
  initialize(s, m) { this.setup(s, m) }
  batchMint(caller, start, uris) {
    const before = this.issued
    try {
      this.reserve(caller, start, uris.length)
      for (const u of uris) need(u.length > 0, 'require', 'Every token needs a metadata link.')
      need(this.owner !== ZERO, 'MintToZeroAddress', 'Tokens go to the owner, and the owner has been renounced, so nothing can be minted.')
    } catch (e) { this.issued = before; throw e }
    uris.forEach((u, i) => { this.urls.set(start + i, u); this.holders.set(start + i, this.owner) })
  }
  tokenURI(id) {
    need(this.urls.has(id), 'require', 'That token hasn’t been minted.')
    return this.urls.get(id)
  }
  ownerOf(id) {
    need(this.holders.has(id), 'OwnerQueryForNonexistentToken', 'That token hasn’t been minted.')
    return this.holders.get(id)
  }
}

export class Art1155 extends Creator {
  constructor() { super(); this.kind = 'ERC-1155'; this.balances = new Map() }
  initialize(s, m) { this.setup(s, m) }
  batchMint(caller, start, uris) {
    const before = this.issued
    try {
      this.reserve(caller, start, uris.length)
      for (const u of uris) need(u.length > 0, 'require', 'Every token needs a metadata link.')
      need(this.owner !== ZERO, 'ERC1155InvalidReceiver', 'Tokens go to the owner, and the owner has been renounced, so nothing can be minted.')
    } catch (e) { this.issued = before; throw e }
    uris.forEach((u, i) => { this.urls.set(start + i, u); this.balances.set(this.owner + ':' + (start + i), 1) })
  }
  uri(id) { return this.urls.get(id) || '' }
  balanceOf(who, id) { return this.balances.get(who + ':' + id) || 0 }
}

// SaaSPaymentSplitter: pays the Foundry's service fee against a quote the Foundry signed.
export class Splitter {
  constructor(treasury, relayer, usdc, signer, bps) {
    need(treasury !== ZERO && relayer !== ZERO && treasury !== relayer && usdc !== ZERO && signer !== ZERO && bps <= 10000, 'require',
      'Needs two different payout wallets, a USDC contract, a signer and a share of 100% or less.')
    Object.assign(this, {treasury, relayer, usdc, signer, bps, processed: new Set(), paid: {}})
  }
  // A quote is what the Foundry's signer signs: (invoice, payer, token, amount, expiry).
  static quote(by, invoice, payer, token, amount, expiry) { return {by, invoice: String(invoice), payer, token, amount: BigInt(amount), expiry} }
  pay(caller, invoice, token, amount, expiry, sig, value, now) {
    amount = BigInt(amount); value = BigInt(value)
    need(!this.processed.has(String(invoice)) && invoice !== 0n && invoice !== 0 && now <= expiry && amount > 0n, 'require',
      'This order is already paid, expired, has no number or has no amount.')
    const valid = sig && sig.by === this.signer && sig.invoice === String(invoice) && sig.payer === caller && sig.token === token && sig.amount === amount && sig.expiry === expiry
    need(valid, 'require', 'The quote’s signature doesn’t match this payer and these terms.')
    if (token === ZERO) need(value === amount, 'require', 'Send exactly the quoted amount of ETH.')
    else need(token === this.usdc && value === 0n, 'require', 'Only USDC is accepted, with no ETH attached.')
    this.processed.add(String(invoice))
    const a = amount * BigInt(this.bps) / 10000n, b = amount - a
    const add = (who, x) => { this.paid[who] = (this.paid[who] || 0n) + x }
    add(this.treasury, a); add(this.relayer, b)
    return {treasuryShare: a, relayerShare: b}
  }
}
