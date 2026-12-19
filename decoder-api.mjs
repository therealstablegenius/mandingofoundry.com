// Contract Decoder API for Mandingo Foundry (Base mainnet).
// GET  /api/decode/source?address=0x…  verified source (Sourcify, then Blockscout), proxy logic, owner; or a bytecode reading when unverified
// POST /api/decode/summary {facts}      plain-words summary from Workers AI, kept only if it passes the proof gate
// POST /api/decode/email                sends the report from the Foundry once Email Sending + Turnstile are configured
import {analyze, analyzeBytecode, facts} from './public/decoder/analyze.js'
import {reportHTML, reportText} from './public/decoder/report.js'

const CHAIN = 8453, RPCS = ['https://base-rpc.publicnode.com', 'https://base.drpc.org', 'https://mainnet.base.org', 'https://1rpc.io/base']
let rpcList = RPCS // a private endpoint in env.BASE_RPC goes first
const IMPL_SLOT = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc'
const ADMIN_SLOT = '0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103'
const ZERO = '0x0000000000000000000000000000000000000000'
const json = (body, status = 200, extra = {}) => Response.json(body, {status, headers: {'cache-control': 'no-store', ...extra}})
const isAddr = a => /^0x[0-9a-fA-F]{40}$/.test(a || '')

// One batched JSON-RPC request, failing over across endpoints (rate limits, outages).
// Each call: [method, params, optional=false]. Optional calls (like owner()) may fail without failing the batch.
async function rpcBatch(calls) {
  let last
  for (const url of rpcList) {
    try {
      const r = await fetch(url, {method: 'POST', headers: {'content-type': 'application/json'}, signal: AbortSignal.timeout(6000), body: JSON.stringify(calls.map(([method, params], id) => ({jsonrpc: '2.0', id, method, params})))})
      if (!r.ok) { last = new Error('Base RPC ' + r.status); continue }
      const out = await r.json(); if (!Array.isArray(out)) { last = new Error('Base RPC sent no batch'); continue }
      const byId = Object.fromEntries(out.map(x => [x.id, x]))
      if (calls.some(([, , optional], i) => !optional && (!byId[i] || byId[i].error))) { last = new Error(byId[0]?.error?.message || 'Base RPC error'); continue }
      return calls.map((_, i) => byId[i]?.error ? null : byId[i]?.result ?? null)
    } catch (e) { last = e }
  }
  throw last || new Error('Base RPC unavailable')
}
const rpc = async (method, params) => (await rpcBatch([[method, params]]))[0]
const slotAddr = v => { if (!v || /^0x0*$/.test(v)) return null; const a = '0x' + v.slice(-40); return a === ZERO ? null : a }

// ---- bytecode (ported from the Rust engine, with its scanning fixed) ----
export function readBytecode(hex) {
  let b = hex.startsWith('0x') ? hex.slice(2) : hex
  const bytes = new Uint8Array(b.length / 2); for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(b.substr(i * 2, 2), 16)
  if (bytes.length === 45 && b.startsWith('363d3d373d3d3d363d73')) return {clone: '0x' + b.slice(20, 60), size: 45, selectors: [], opcodes: {}}
  // Solidity appends CBOR metadata; its length is in the last two bytes. Don't read it as instructions.
  let end = bytes.length
  if (end > 2) { const meta = (bytes[end - 2] << 8) | bytes[end - 1]; if (meta + 2 <= end && meta > 0 && (bytes[end - meta - 2] & 0xf0) === 0xa0) end -= meta + 2 }
  const ops = []; for (let i = 0; i < end;) { const op = bytes[i]; if (op >= 0x60 && op <= 0x7f) { const n = op - 0x5f; ops.push([op, b.substr((i + 1) * 2, n * 2)]); i += 1 + n } else { ops.push([op]); i++ } }
  const selectors = [], opcodes = {}
  for (let k = 0; k < ops.length; k++) {
    const [op, data] = ops[k]
    if (op === 0xf4) opcodes.delegatecall = true
    if (op === 0xff) opcodes.selfdestruct = true
    // A dispatcher compares the call's selector: PUSH4 sel [DUP] EQ. A bare PUSH4 is often just a constant.
    if (op === 0x63 && data && data !== '00000000' && data !== 'ffffffff' && (ops[k + 1]?.[0] === 0x14 || (ops[k + 2]?.[0] === 0x14 && ops[k + 1][0] >= 0x80 && ops[k + 1][0] <= 0x8f)) && !selectors.includes('0x' + data)) selectors.push('0x' + data)
  }
  return {size: bytes.length, selectors, opcodes}
}
// Built-in names for the most common selectors, used when the database is slow or down.
const LOCAL_SIGS = {"0x06fdde03":"name()","0x95d89b41":"symbol()","0x313ce567":"decimals()","0x18160ddd":"totalSupply()","0x70a08231":"balanceOf(address)","0xa9059cbb":"transfer(address,uint256)","0x23b872dd":"transferFrom(address,address,uint256)","0x095ea7b3":"approve(address,uint256)","0xdd62ed3e":"allowance(address,address)","0x8da5cb5b":"owner()","0xf2fde38b":"transferOwnership(address)","0x715018a6":"renounceOwnership()","0x79ba5097":"acceptOwnership()","0x8456cb59":"pause()","0x3f4ba83a":"unpause()","0x5c975abb":"paused()","0x40c10f19":"mint(address,uint256)","0xa0712d68":"mint(uint256)","0x42966c68":"burn(uint256)","0x79cc6790":"burnFrom(address,uint256)","0x6352211e":"ownerOf(uint256)","0xc87b56dd":"tokenURI(uint256)","0x42842e0e":"safeTransferFrom(address,address,uint256)","0xb88d4fde":"safeTransferFrom(address,address,uint256,bytes)","0xa22cb465":"setApprovalForAll(address,bool)","0xe985e9c5":"isApprovedForAll(address,address)","0x081812fc":"getApproved(uint256)","0x01ffc9a7":"supportsInterface(bytes4)","0x2a55205a":"royaltyInfo(uint256,uint256)","0x2f2ff15d":"grantRole(bytes32,address)","0xd547741f":"revokeRole(bytes32,address)","0x36568abe":"renounceRole(bytes32,address)","0x91d14854":"hasRole(bytes32,address)","0x248a9ca3":"getRoleAdmin(bytes32)","0x3659cfe6":"upgradeTo(address)","0x4f1ef286":"upgradeToAndCall(address,bytes)","0x5c60da1b":"implementation()","0xf851a440":"admin()","0x8f283970":"changeAdmin(address)","0x52d1902d":"proxiableUUID()","0x8129fc1c":"initialize()","0x3ccfd60b":"withdraw()","0xd505accf":"permit(address,address,uint256,uint256,uint8,bytes32,bytes32)","0x7ecebe00":"nonces(address)","0x3644e515":"DOMAIN_SEPARATOR()","0x39509351":"increaseAllowance(address,uint256)","0xa457c2d7":"decreaseAllowance(address,uint256)","0x4e1273f4":"balanceOfBatch(address[],uint256[])","0x2eb2c2d6":"safeBatchTransferFrom(address,address,uint256[],uint256[],bytes)","0x0e89341c":"uri(uint256)","0xe8a3d485":"contractURI()","0xd5abeb01":"maxSupply()","0x355274ea":"cap()","0x55f804b3":"setBaseURI(string)","0x404e5129":"blacklist(address,bool)","0x8a8c523c":"enableTrading()","0x69fe0e2d":"setFee(uint256)","0xac9650d8":"multicall(bytes[])","0x84b0196e":"eip712Domain()"}
// Local names first (works offline); the signature database is an optional fallback (env SIGNATURES_REMOTE=off disables it).
export async function names(selectors, {remote = true} = {}) {
  if (!selectors.length) return []
  const map = {}, ask = remote ? selectors.filter(s => !LOCAL_SIGS[s]) : [], cache = globalThis.caches?.default
  for (let i = 0; i < ask.length; i += 40) {
    const u = 'https://api.4byte.sourcify.dev/signature-database/v1/lookup?filter=true&function=' + ask.slice(i, i + 40).sort().join(',')
    try {
      let r = cache && await cache.match(u)
      if (!r) { r = await fetch(u, {signal: AbortSignal.timeout(4000)}); if (r.ok && cache) { const keep = new Response(r.clone().body, r); keep.headers.set('cache-control', 'public, max-age=86400'); await cache.put(u, keep) } }
      if (r.ok) Object.assign(map, (await r.json()).result?.function || {})
    } catch {}
  }
  return selectors.map(s => LOCAL_SIGS[s] || map[s]?.find(e => !e.filtered)?.name || map[s]?.[0]?.name || s)
}

// ---- verified source ----
async function sourcify(addr) {
  const r = await fetch(`https://sourcify.dev/server/v2/contract/${CHAIN}/${addr}?fields=sources,compilation,proxyResolution`)
  if (!r.ok) return null
  const j = await r.json(), sources = {}
  for (const [p, v] of Object.entries(j.sources || {})) sources[p] = v.content
  if (!Object.keys(sources).length) return null
  const pr = j.proxyResolution
  return {sources, name: j.compilation?.name, verifiedBy: 'Sourcify', proxy: pr?.isProxy ? {isProxy: true, kind: pr.proxyType, implementations: pr.implementations || []} : null}
}
async function blockscout(addr) {
  const r = await fetch(`https://base.blockscout.com/api/v2/smart-contracts/${addr}`)
  if (!r.ok) return null
  const j = await r.json(); if (!j.source_code) return null
  const sources = {[j.file_path || (j.name || 'Contract') + '.sol']: j.source_code}
  for (const s of j.additional_sources || []) sources[s.file_path] = s.source_code
  return {sources, name: j.name, verifiedBy: 'Blockscout', proxy: null}
}
const verified = async a => (await sourcify(a).catch(() => null)) || (await blockscout(a).catch(() => null))

// Offline / fixture mode: everything lookup() learns from bytecode and proxy slots, with no RPC.
export function inspectBytecode(code, {implSlot, adminSlot} = {}) {
  if (!code || code === '0x') return {isContract: false}
  const bc = readBytecode(code), impl = slotAddr(implSlot) || bc.clone
  return {isContract: true, ...bc, proxy: impl ? {isProxy: true, kind: bc.clone ? 'EIP-1167' : 'EIP-1967', implementations: [{address: impl}], admin: slotAddr(adminSlot)} : null}
}
export async function lookup(address, opts = {}) {
  const addr = address.toLowerCase()
  const [code, implSlot, adminSlot, ownerRaw] = await rpcBatch([['eth_getCode', [addr, 'latest']], ['eth_getStorageAt', [addr, IMPL_SLOT, 'latest']], ['eth_getStorageAt', [addr, ADMIN_SLOT, 'latest']], ['eth_call', [{to: addr, data: '0x8da5cb5b'}, 'latest'], true]])
  if (!code || code === '0x') return {ok: false, error: 'There is no contract at this address on Base. It may be a wallet, or a contract on another chain.'}
  const owner = ownerRaw && ownerRaw.length === 66 ? '0x' + ownerRaw.slice(-40) : null
  const bc = inspectBytecode(code, {implSlot, adminSlot})
  let proxy = bc.proxy
  const own = await verified(addr)
  if (own?.proxy) proxy = {...own.proxy, admin: proxy?.admin || null}
  const logic = proxy?.implementations?.[0]?.address
  if (logic) {
    const src = await verified(logic.toLowerCase())
    if (src) { proxy.implementations[0].name = src.name; return {ok: true, mode: 'source', address: addr, name: src.name, sources: src.sources, verifiedBy: src.verifiedBy, proxy, owner} }
    const lc = readBytecode(await rpc('eth_getCode', [logic, 'latest']))
    return {ok: true, mode: 'bytecode', address: addr, name: own?.name, signatures: await names(lc.selectors, opts), opcodes: lc.opcodes, size: lc.size, proxy, owner}
  }
  if (own) return {ok: true, mode: 'source', address: addr, name: own.name, sources: own.sources, verifiedBy: own.verifiedBy, proxy, owner}
  return {ok: true, mode: 'bytecode', address: addr, signatures: await names(bc.selectors, opts), opcodes: bc.opcodes, size: bc.size, proxy, owner}
}
export function decode(look) { // shared by the page and the emailer
  const meta = {name: look.name, proxy: look.proxy, owner: look.owner}
  return look.mode === 'bytecode' ? analyzeBytecode({...look, ...meta}) : analyze(look.sources, meta)
}

// ---- AI summary with a proof gate ----
export function proofGate(text, facts) {
  if (typeof text !== 'string') return null
  const t = text.trim().replace(/^["']|["']$/g, '')
  if (t.length < 40 || t.length > 900 || /https?:|www\.|<|\[/.test(t)) return null
  const known = new Set([...facts.functions.map(f => f.name), ...facts.flags.flatMap(f => f.functions), facts.name])
  for (const m of t.matchAll(/`([^`]+)`/g)) if (!known.has(m[1])) return null
  if (/\b(safe|guaranteed|audited|scam|rug ?pull|buy|sell now|invest)\b/i.test(t)) return null // no verdicts or advice
  return t
}
export async function summarize(facts, env) {
  if (!env.AI) return null
  const out = await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {max_tokens: 260, temperature: 0.2, messages: [
    {role: 'system', content: 'You explain smart contracts to people who are not programmers. Use only the facts given. Write 3 or 4 plain sentences: what the contract is, who controls what, and what a holder should watch. Put function names in backticks and use only names from the facts. Never call a contract safe, a scam, or a good or bad investment, and never give financial advice. No lists, links or headings.'},
    {role: 'user', content: JSON.stringify(facts)}]})
  return proofGate(out?.response, facts)
}

// ---- router ----
export async function handleDecode(request, env, ctx) {
  const url = new URL(request.url), p = url.pathname
  rpcList = env.BASE_RPC && /^https:\/\//.test(env.BASE_RPC) ? [env.BASE_RPC, ...RPCS] : RPCS
  try {
    if (p === '/api/decode/source') {
      if (request.method !== 'GET') return json({error: 'GET only'}, 405)
      const address = url.searchParams.get('address')
      if (!isAddr(address)) return json({error: 'Enter a contract address: 0x followed by 40 letters and numbers.'}, 400)
      const key = new Request('https://cache.mandingofoundry.com/decode/' + address.toLowerCase()), cache = globalThis.caches?.default
      const hit = cache && await cache.match(key); if (hit) return hit
      const body = await lookup(address, {remote: env.SIGNATURES_REMOTE !== 'off'}), res = Response.json(body, {status: body.ok ? 200 : 404, headers: {'cache-control': 'public, max-age=600'}})
      if (cache && body.ok) ctx?.waitUntil?.(cache.put(key, res.clone()))
      return res
    }
    if (p === '/api/decode/summary') {
      if (request.method !== 'POST') return json({error: 'POST only'}, 405)
      const raw = await request.text(); if (raw.length > 24000) return json({error: 'Too large'}, 413)
      let facts; try { facts = JSON.parse(raw).facts } catch { return json({error: 'Send JSON'}, 400) }
      if (!facts || !Array.isArray(facts.functions) || !Array.isArray(facts.flags)) return json({error: 'Send {facts}'}, 400)
      return json({ai: await summarize(facts, env).catch(() => null)})
    }
    if (p === '/api/decode/email') {
      const live = !!(env.EMAIL && env.TURNSTILE_SECRET)
      if (request.method === 'GET') return json({mode: live ? 'send' : 'mailto'})
      if (!live) return json({mode: 'mailto'}, 501)
      if (request.method !== 'POST') return json({error: 'POST only'}, 405)
      const raw = await request.text(); if (raw.length > 400000) return json({error: 'Too large'}, 413)
      let b; try { b = JSON.parse(raw) } catch { return json({error: 'Send JSON'}, 400) }
      if (!/^[^\s@<>",;]{1,64}@[^\s@<>",;]{1,190}\.[a-z]{2,}$/i.test(b.to || '')) return json({error: 'Enter a valid email address.'}, 400)
      const form = new FormData(); form.append('secret', env.TURNSTILE_SECRET); form.append('response', b.turnstile || ''); form.append('remoteip', request.headers.get('cf-connecting-ip') || '')
      const tv = await (await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {method: 'POST', body: form})).json()
      if (!tv.success) return json({error: 'Please complete the check and try again.'}, 403)
      let look
      if (isAddr(b.address)) look = await lookup(b.address, {remote: env.SIGNATURES_REMOTE !== 'off'})
      else if (b.sources && typeof b.sources === 'object') look = {ok: true, mode: 'source', sources: b.sources}
      else return json({error: 'Send an address or sources'}, 400)
      if (!look.ok) return json({error: look.error}, 404)
      const r = decode(look); if (!r.ok) return json({error: r.error}, 422)
      const meta = {address: look.address, proxy: look.proxy, verifiedBy: look.verifiedBy, requested: true, ai: await summarize(facts(r), env).catch(() => null)}
      await env.EMAIL.send({to: b.to, from: env.EMAIL_FROM || 'reports@mandingofoundry.com', subject: `Contract report: ${r.name} · Mandingo Foundry`, html: reportHTML(r, meta), text: reportText(r, meta, 20000)})
      return json({sent: true})
    }
    return json({error: 'Not found'}, 404)
  } catch (e) { return json({error: 'The lookup failed: ' + (e.message || 'unknown error') + '. Try again in a moment.'}, 502) }
}
