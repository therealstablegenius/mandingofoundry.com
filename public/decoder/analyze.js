// Mandingo Foundry Contract Decoder: reads Solidity source and explains it in plain language.
// Runs in the browser (uploads never leave the device) and in Node for tests. It is a careful
// reading of the code, not a security audit: it reports what the code says, not what it should say.

const words = s => s.replace(/^_+/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase().trim()

// Remove comments while leaving string literals intact.
export function stripComments(src) {
  let out = '', i = 0
  while (i < src.length) {
    const c = src[i], n = src[i + 1]
    if (c === '"' || c === "'") { const q = c; let j = i + 1; while (j < src.length && src[j] !== q) { if (src[j] === '\\') j++; j++ } out += src.slice(i, j + 1); i = j + 1 }
    else if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') i++ }
    else if (c === '/' && n === '*') { const end = src.indexOf('*/', i + 2); i = end < 0 ? src.length : end + 2; out += ' ' }
    else { out += c; i++ }
  }
  return out
}
// Index of the brace that closes the one at `open`, skipping strings.
function closeBrace(s, open) {
  let depth = 0
  for (let i = open; i < s.length; i++) {
    const c = s[i]
    if (c === '"' || c === "'") { const q = c; i++; while (i < s.length && s[i] !== q) { if (s[i] === '\\') i++; i++ } continue }
    if (c === '{') depth++
    else if (c === '}' && --depth === 0) return i
  }
  return s.length - 1
}
function splitTop(s, sep = ',') { const out = []; let depth = 0, cur = ''; for (const c of s) { if ('([{'.includes(c)) depth++; if (')]}'.includes(c)) depth--; if (c === sep && depth === 0) { out.push(cur); cur = '' } else cur += c } if (cur.trim()) out.push(cur); return out.map(x => x.trim()) }
function parenEnd(s, open) { let d = 0; for (let i = open; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')' && --d === 0) return i } return s.length - 1 }

export function parse(sources) {
  const contracts = new Map()
  for (const [path, raw] of Object.entries(sources)) {
    const s = stripComments(raw), re = /\b(abstract\s+)?(contract|interface|library)\s+([A-Za-z_]\w*)([^{;]*)\{/g
    let m
    while ((m = re.exec(s))) {
      const open = m.index + m[0].length - 1, close = closeBrace(s, open), body = s.slice(open + 1, close)
      const isPart = m[4].match(/\bis\b([\s\S]*)$/), bases = isPart ? splitTop(isPart[1]).map(b => b.replace(/\(.*$/s, '').trim()).filter(Boolean) : []
      contracts.set(m[3], {name: m[3], kind: m[1] ? 'abstract' : m[2], bases, path, ...members(body)})
      re.lastIndex = close + 1
    }
  }
  return contracts
}
function members(body) {
  const functions = [], modifiers = new Map(), state = []
  const re = /\b(function\s+([A-Za-z_]\w*)|constructor|receive|fallback|modifier\s+([A-Za-z_]\w*))\s*\(/g
  let m
  while ((m = re.exec(body))) {
    const pOpen = m.index + m[0].length - 1, pClose = parenEnd(body, pOpen)
    let j = pClose + 1; while (j < body.length && body[j] !== '{' && body[j] !== ';') { if (body[j] === '(') j = parenEnd(body, j); j++ }
    const header = body.slice(pClose + 1, j), hasBody = body[j] === '{', end = hasBody ? closeBrace(body, j) : j
    const code = hasBody ? body.slice(j + 1, end) : ''
    if (m[3]) modifiers.set(m[3], code)
    else {
      const name = m[2] || m[1]
      functions.push({name, params: splitTop(body.slice(pOpen + 1, pClose)).filter(Boolean), ...headerInfo(header, name), code, hasBody})
    }
    re.lastIndex = end + 1
  }
  // Public state variables get automatic read functions.
  const flat = body.replace(/\{[^{}]*\}/g, '{}')
  const sv = /(?:^|[;{}])\s*([A-Za-z_][\w.]*(?:\s*\[[^\]]*\])*|mapping\s*\([^;]*?\))\s+(?:[a-z]+\s+)*public\s+(?:[a-z]+\s+)*([A-Za-z_]\w*)\s*(?:=[^;]*)?;/gm
  while ((m = sv.exec(flat))) state.push(m[2])
  return {functions, modifiers, publicVars: state}
}
function headerInfo(h, name) {
  const clean = h.replace(/returns\s*\([^)]*\)/g, ' ').replace(/override\s*\([^)]*\)/g, ' override ')
  const toks = clean.match(/[A-Za-z_]\w*(\s*\([^)]*\))?/g) || []
  const vis = ['public', 'external', 'internal', 'private'].find(v => toks.includes(v)) || (['constructor', 'receive', 'fallback'].includes(name) ? 'external' : 'public')
  const mut = ['view', 'pure', 'payable'].find(v => toks.includes(v)) || 'nonpayable'
  const skip = new Set(['public', 'external', 'internal', 'private', 'view', 'pure', 'payable', 'virtual', 'override', 'returns', 'memory', 'calldata', 'storage'])
  const mods = toks.filter(t => !skip.has(t.replace(/\s*\(.*$/, ''))).map(t => ({name: t.replace(/\s*\(.*$/s, ''), args: (t.match(/\((.*)\)/s) || [])[1] || ''}))
  return {visibility: vis, mutability: mut, modifiers: mods}
}

// Every function the main contract exposes, most-derived definition first.
function linearize(contracts, main) {
  const order = [], seen = new Set()
  const walk = n => { if (seen.has(n)) return; seen.add(n); const c = contracts.get(n); if (!c) return; order.push(c); for (const b of [...c.bases].reverse()) walk(b) }
  walk(main)
  return order
}
export function pickMain(contracts, hint) {
  if (hint && contracts.has(hint)) return hint
  const used = new Set([...contracts.values()].flatMap(c => c.bases))
  const cands = [...contracts.values()].filter(c => c.kind === 'contract' && !used.has(c.name))
  const all = cands.length ? cands : [...contracts.values()].filter(c => c.kind !== 'interface' && c.kind !== 'library')
  return (all.sort((a, b) => linearize(contracts, b.name).reduce((n, c) => n + c.functions.length, 0) - linearize(contracts, a.name).reduce((n, c) => n + c.functions.length, 0))[0] || [...contracts.values()][0])?.name
}

const ROLE_WORDS = {onlyOwner: 'the owner', onlyAdmin: 'an admin', onlyMinter: 'the minter', onlyOperator: 'an operator', onlyGovernance: 'governance', ifAdmin: 'the proxy admin', onlyProxy: 'calls through the proxy', onlyInitializing: 'setup code only'}
function access(fn, modsDef, order) {
  const who = new Set(), notes = new Set(), visited = new Set()
  const internal = new Map(); for (const c of [...order].reverse()) for (const f of c.functions) if (['internal', 'private'].includes(f.visibility) && f.hasBody) internal.set(f.name, f.code)
  const scan = (code, depth = 0) => {
    if (depth < 2) for (const call of code.matchAll(/\b([A-Za-z_]\w*)\s*\(/g)) { const k = call[1]; if (internal.has(k) && !visited.has(k)) { visited.add(k); scan(internal.get(k), depth + 1) } }
    if (/msg\.sender\s*(==|!=)\s*owner\b|_checkOwner\s*\(|owner\(\)\s*(==|!=)\s*msg\.sender|msg\.sender\s*(==|!=)\s*owner\(\)/.test(code)) who.add('the owner')
    for (const r of code.matchAll(/(?:_checkRole|hasRole)\s*\(\s*([A-Za-z_]\w*)/g)) who.add('accounts with ' + words(r[1]).replace(/ role$/, '') + ' role')
    for (const r of code.matchAll(/msg\.sender\s*(?:==|!=)\s*([A-Za-z_]\w*)\b/g)) if (!/owner/.test(r[1])) who.add('the ' + words(r[1]))
    for (const r of code.matchAll(/(?:require\s*\(|if\s*\(\s*!?)\s*_?([A-Za-z_]\w*)\s*\[\s*msg\.sender\s*\]\s*[,)]/g)) who.add('approved ' + words(r[1].replace(/^(is|_is)/, '')))
    if (/tx\.origin/.test(code)) notes.add('uses tx.origin')
  }
  for (const m of fn.modifiers) {
    if (ROLE_WORDS[m.name]) who.add(ROLE_WORDS[m.name])
    else if (m.name === 'onlyRole') who.add('accounts with ' + words(m.args.trim() || 'a').replace(/ role$/, '') + ' role')
    else if (m.name === 'whenNotPaused') notes.add('only while not paused')
    else if (m.name === 'whenPaused') notes.add('only while paused')
    else if (m.name === 'nonReentrant') notes.add('blocks re-entry')
    else if (m.name === 'initializer' || m.name === 'reinitializer') notes.add('only once, at setup')
    else { const def = order.map(c => c.modifiers.get(m.name)).find(Boolean); if (def) scan(def); else if (/^only/.test(m.name)) who.add('the ' + words(m.name.slice(4))) }
  }
  scan(fn.code)
  return {who: [...who], notes: [...notes]}
}
function refusals(code) {
  const out = new Set()
  for (const r of code.matchAll(/require\s*\(([\s\S]*?),\s*"([^"]+)"\s*\)/g)) out.add(r[2])
  for (const r of code.matchAll(/revert\s+([A-Z]\w*)\s*\(/g)) out.add(words(r[1]))
  for (const r of code.matchAll(/revert\s*\(\s*"([^"]+)"/g)) out.add(r[1])
  return [...out].slice(0, 6)
}
function explain(fn, who) {
  const n = fn.name, l = n.toLowerCase(), code = fn.code
  if (n === 'constructor') return ['setup', 'Runs once when the contract is deployed, to set it up.']
  if (/^(initialize|init|__init)/.test(n)) return ['setup', 'Sets the contract up after it is created. It can run only once.']
  if (n === 'receive' || n === 'fallback') return ['payments', 'Runs when someone sends ETH straight to the contract' + (n === 'fallback' ? ' or calls a function it doesn’t have' : '') + '.']
  if (fn.mutability === 'view' || fn.mutability === 'pure') return ['read', 'Read only: reports ' + words(n.replace(/^get/, '')) + '. Changes nothing.']
  if (/upgrade/.test(l) || /changeadmin/.test(l)) return ['upgrade', 'Replaces or redirects the contract’s code. Whoever can call it can change what the contract does.']
  if (/^(transferownership|renounceownership|acceptownership)$/.test(l)) return ['control', l === 'renounceownership' ? 'Gives up ownership for good, removing every owner-only power.' : 'Hands control of the contract to a new owner.']
  if (/^(grantrole|revokerole|renouncerole)$/.test(l)) return ['control', l === 'grantrole' ? 'Gives an address a role and the powers that come with it.' : 'Takes a role away from an address.']
  if (/^(pause|unpause)$/.test(l) || /\b_pause\(|\b_unpause\(/.test(code)) return ['pausing', l.startsWith('un') ? 'Turns the contract back on after a pause.' : 'Freezes the contract’s paused functions, often transfers.']
  if (/blacklist|blocklist|denylist|ban|bot/.test(l)) return ['lists', 'Adds or removes addresses from a block list, which can stop them from using the contract.']
  if (/whitelist|allowlist|exclude|exempt/.test(l)) return ['lists', 'Changes which addresses get special treatment, such as skipping fees or limits.']
  if (/trading|launch|enabletrade|opentrade/.test(l)) return ['trading', 'Turns trading on or off for everyone else.']
  if (/fee|tax/.test(l) && /^(set|update|change)/.test(l)) return ['fees', 'Changes the fee or tax charged on activity.']
  if (/maxtx|maxwallet|limit/.test(l) && /^(set|update|change|remove)/.test(l)) return ['limits', 'Changes the limits on how much an address can hold or move.']
  if (/^(approve|setapprovalforall|permit|increaseallowance|decreaseallowance)$/.test(l)) return ['approvals', 'Lets another address spend or move the caller’s tokens.']
  if (/^(add|remove|configure|update|set|grant|revoke)\w*minter/.test(l)) return ['control', /^(remove|revoke)/.test(l) ? 'Takes away an address’s permission to create new tokens.' : 'Gives an address permission to create new tokens, or changes how many it may create.']
  if (/^(set|update|change|configure)/.test(l)) return ['settings', 'Changes the setting “' + words(n.replace(/^(set|update|change|configure)/, '')) + '”.']
  if (/mint/.test(l) || /\b_mint\w*\s*\(|\b_safeMint\s*\(/.test(code)) return ['mint', 'Creates new tokens' + (who.length ? '.' : ', and anyone can call it.')]
  if (/burn/.test(l) || /\b_burn\w*\s*\(/.test(code)) return ['burn', 'Destroys tokens for good.']
  if (/^(approve|setapprovalforall|permit|increaseallowance|decreaseallowance)$/.test(l)) return ['approvals', 'Lets another address spend or move the caller’s tokens.']
  if (/transfer/.test(l)) return ['transfers', 'Moves tokens from one address to another.']
  if (/withdraw|sweep|rescue|recover|claim|release/.test(l) || /\.call\s*\{\s*value|\.transfer\s*\(|\.send\s*\(|safeTransfer\s*\(/.test(code)) return ['funds', 'Sends money or tokens out of the contract.']
  if (/^(set|update|change|configure)/.test(l)) return ['settings', 'Changes the setting “' + words(n.replace(/^(set|update|change|configure)/, '')) + '”.']
  if (fn.mutability === 'payable') return ['payments', 'Accepts ETH with the call and ' + words(n) + '.']
  return ['other', 'Performs “' + words(n) + '”.']
}

const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many)
export function analyze(sources, meta = {}) {
  const contracts = parse(sources)
  const main = pickMain(contracts, meta.name)
  if (!main) return {ok: false, error: 'No Solidity contract found in this source.'}
  const order = linearize(contracts, main), seen = new Set(), fns = []
  for (const c of order) for (const f of c.functions) {
    const key = f.name + '/' + f.params.length
    if (!f.hasBody && f.name !== 'constructor') continue
    if (f.name !== 'constructor' && seen.has(key)) continue
    if (f.name === 'constructor' && c.name !== main) continue
    seen.add(key)
    if (!['public', 'external'].includes(f.visibility) || (!f.hasBody && c.kind === 'interface')) continue
    const acc = f.name === 'constructor' ? {who: ['the deployer, once'], notes: []} : access(f, null, order), [category, does] = explain(f, acc.who)
    fns.push({name: f.name, from: c.name, params: f.params.map(p => p.replace(/\s+/g, ' ')), mutability: f.mutability, category, does, who: acc.who, notes: acc.notes, refuses: refusals(f.code), code: f.code})
  }
  for (const c of order) for (const v of c.publicVars) if (!fns.some(f => f.name === v)) fns.push({name: v, from: c.name, params: [], mutability: 'view', category: 'read', does: 'Read only: reports ' + words(v) + '. Changes nothing.', who: [], notes: [], refuses: [], code: ''})
  const all = order.flatMap(c => c.functions), allCode = all.map(f => f.code).join('\n'), names = new Set(fns.map(f => f.name))
  const type = names.has('ownerOf') && names.has('tokenURI') ? 'ERC-721 NFT collection' : names.has('balanceOfBatch') ? 'ERC-1155 multi-token collection' : names.has('totalSupply') && names.has('balanceOf') && names.has('transfer') ? 'ERC-20 token' : /upgradeTo|_implementation|delegatecall/.test(allCode) && fns.length < 12 ? 'proxy' : 'smart contract'
  const restricted = fns.filter(f => f.who.length && f.category !== 'read' && f.category !== 'setup')
  const flags = [], flag = (level, title, detail, list) => flags.push({level, title, detail, functions: (list || []).map(f => f.name)})
  const by = cat => restricted.filter(f => f.category === cat)
  if (meta.proxy?.isProxy) flag('high', 'Upgradeable: the code can be changed', 'This address is a proxy. Its logic lives in another contract that an admin can swap out, so what it does today can change later.')
  else if (by('upgrade').length || /_authorizeUpgrade|upgradeToAndCall/.test(allCode)) flag('high', 'Upgradeable: the code can be changed', 'Whoever controls upgrades can replace the contract’s logic.', by('upgrade'))
  if (by('mint').length) { const capped = /maxSupply|MAX_SUPPLY|cap\b|_cap\b|totalSupply\(\)\s*\+.*<=|maxMint|minterAllowed|minterAllowance|mintAllowance/i.test(by('mint').map(f => f.code).join('') + allCode); flag(capped ? 'caution' : 'high', 'Privileged minting' + (capped ? '' : ' with no visible cap'), 'Special accounts can create new tokens' + (capped ? ', within limits written in the code, such as a supply cap or a per-minter allowance.' : '. No supply cap was found, which can dilute holders.'), by('mint')) }
  if (by('lists').some(f => /blacklist|blocklist|denylist|ban|bot/i.test(f.name))) flag('high', 'Addresses can be blocked', 'Special accounts can add addresses to a block list, which can stop them from selling or transferring.', by('lists').filter(f => /blacklist|blocklist|denylist|ban|bot/i.test(f.name)))
  if (by('trading').length) flag('high', 'Trading can be switched on or off', 'Special accounts control whether others can trade. A switch like this is how some tokens trap buyers.', by('trading'))
  if (by('fees').length) { const capped = by('fees').some(f => /require\s*\([^;]*(<=|<)\s*\w*/.test(f.code)); flag(capped ? 'caution' : 'high', 'Fees can be changed' + (capped ? '' : ' with no visible limit'), capped ? 'Fees can be adjusted within a limit written in the code.' : 'Fees or taxes can be raised and no upper limit was found.', by('fees')) }
  if (by('pausing').length) flag('caution', 'The contract can be paused', 'Special accounts can freeze the paused functions, which often include transfers.', by('pausing'))
  if (by('limits').length) flag('caution', 'Holding or transfer limits can change', 'Special accounts can change how much an address may hold or move.', by('limits'))
  if (by('funds').length) flag('caution', 'Special accounts can move funds out', 'Some restricted functions send money or tokens out of the contract.', by('funds'))
  if (/selfdestruct\s*\(/.test(allCode)) flag('high', 'Can self-destruct', 'The code can call selfdestruct, which removes the contract’s code and sends its ETH away.')
  if (/tx\.origin/.test(allCode)) flag('caution', 'Uses tx.origin', 'Checking tx.origin for permissions can be tricked by malicious contracts.')
  if (/delegatecall/.test(allCode) && !meta.proxy?.isProxy) flag('caution', 'Runs outside code (delegatecall)', 'The contract can run code from another address inside its own storage.')
  if (all.some(f => f.code.split(';').some(st => /\.call\s*(\{[^}]*\})?\s*\(/.test(st) && !/=/.test(st.split(/\.call/)[0]) && !/\b(require|if|return)\b/.test(st)))) flag('caution', 'Unchecked external call', 'At least one external call doesn’t check whether it succeeded.')
  if (!restricted.length) flag('info', 'No special owner powers found', 'Every function that changes something is open to everyone under the same rules. No owner-only or role-only functions were found.')
  if (meta.owner) flag('info', meta.owner === '0x0000000000000000000000000000000000000000' ? 'Ownership has been renounced' : 'Current owner on Base', meta.owner === '0x0000000000000000000000000000000000000000' ? 'The owner is the zero address, so owner-only functions can no longer be used.' : 'Owner-only functions are controlled by ' + meta.owner + '.')
  const rank = {high: 0, caution: 1, info: 2}; flags.sort((a, b) => rank[a.level] - rank[b.level])
  const powers = [...new Set(restricted.flatMap(f => f.who))]
  const summary = [`${main} is ${/^[aeiou]/i.test(type) ? 'an' : 'a'} ${type} with ${plural(fns.filter(f => f.category !== 'read').length, 'function that changes things', 'functions that change things')} and ${plural(fns.filter(f => f.category === 'read').length, 'read-only one', 'read-only ones')}.`,
    restricted.length ? `${restricted.length === 1 ? 'One' : restricted.length} of them can only be used by ${powers.slice(0, 3).join(', ')}${powers.length > 3 ? ' and others' : ''}.` : 'None of them are limited to an owner or role.',
    flags.filter(f => f.level === 'high').length ? 'Biggest things to know: ' + flags.filter(f => f.level === 'high').map(f => f.title.toLowerCase()).join('; ') + '.' : flags.filter(f => f.level === 'caution').length ? 'Worth knowing: ' + flags.filter(f => f.level === 'caution').map(f => f.title.toLowerCase()).join('; ') + '.' : 'No major risk patterns were found in the code.'].join(' ')
  const ORDER = ['upgrade', 'control', 'mint', 'burn', 'fees', 'lists', 'trading', 'limits', 'pausing', 'funds', 'settings', 'transfers', 'approvals', 'payments', 'setup', 'other', 'read']
  fns.sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category) || (b.who.length - a.who.length) || a.name.localeCompare(b.name))
  const used = new Set([...contracts.values()].flatMap(c => c.bases)), others = [...contracts.values()].filter(c => c.kind === 'contract' && !used.has(c.name) && c.name !== main).map(c => c.name)
  return {ok: true, name: main, others, type, summary, flags, functions: fns, contracts: [...contracts.values()].map(c => ({name: c.name, kind: c.kind})), files: Object.keys(sources).length}
}

// The compact, checkable facts the AI summary is written from.
export function facts(report) {
  return {name: report.name, type: report.type, summary: report.summary, flags: report.flags.map(f => ({level: f.level, title: f.title, functions: f.functions})),
    functions: report.functions.filter(f => f.category !== 'read').slice(0, 60).map(f => ({name: f.name, category: f.category, who: f.who.join(', ') || 'anyone'}))}
}

// Contracts with no verified source: read what the bytecode reveals.
// signatures: ['transfer(address,uint256)', '0x12345678' (unknown), ...]; opcodes: {delegatecall, selfdestruct}
const READS = /^(name|symbol|decimals|totalsupply|balanceof|allowance|owner|ownerof|tokenuri|uri|getapproved|isapprovedforall|supportsinterface|paused|implementation|admin|proxiableuuid|nonces|domain_separator|eip712domain|royaltyinfo|contracturi|maxsupply|cap|version|factory|token0|token1|getreserves|price\w*|\w*(open|enabled|active)|(get|is|has|max|min|total)[A-Z_]?\w*)$/i
export function analyzeBytecode({signatures = [], opcodes = {}, proxy, owner, size, name} = {}) {
  const fns = [], unknown = []
  for (const sig of signatures) {
    if (/^0x[0-9a-f]{8}$/i.test(sig)) { unknown.push(sig); continue }
    const fname = sig.slice(0, sig.indexOf('(')), params = sig.slice(sig.indexOf('(') + 1, -1).split(',').filter(Boolean)
    const read = READS.test(fname) && !/^(set|update|transfer|approve|mint|burn)/i.test(fname)
    const [category, does] = explain({name: fname, code: '', params, mutability: read ? 'view' : 'nonpayable'}, [])
    fns.push({name: fname, from: name || 'bytecode', params, mutability: read ? 'view' : 'unknown', category, does, who: [], notes: ['who can call it can’t be read from bytecode'], refuses: [], code: ''})
  }
  const has = c => fns.filter(f => f.category === c && f.category !== 'read'), flags = [], flag = (level, title, detail, list) => flags.push({level, title, detail, functions: (list || []).map(f => f.name)})
  flag('caution', 'Source code is not verified', 'Nobody has published this contract’s source, so this reading comes from its compiled bytecode. Function names come from a public signature database, and who may call each one can’t be checked.')
  if (proxy?.isProxy) flag('high', 'Upgradeable: the code can be changed', 'This address is a proxy. Its logic lives in another contract' + (proxy.kind === 'EIP-1167' ? ' (a minimal clone, which cannot be upgraded itself, but the logic contract it points to is what runs).' : ' that an admin can swap out.'))
  else if (has('upgrade').length) flag('high', 'Upgradeable: the code can be changed', 'It has upgrade functions. If they are restricted, whoever controls them can replace the logic.', has('upgrade'))
  if (has('mint').length) flag('high', 'Has minting functions', 'New tokens can be created. The bytecode doesn’t show who may mint or whether there is a cap.', has('mint'))
  const blocks = fns.filter(f => f.category !== 'read' && /blacklist|blocklist|denylist|ban|bot/i.test(f.name)); if (blocks.length) flag('high', 'Addresses may be blockable', 'It has functions that look like a block list.', blocks)
  if (has('trading').length) flag('high', 'Trading may be switchable', 'It has functions that look like an on/off switch for trading.', has('trading'))
  if (has('fees').length) flag('caution', 'Fees can be changed', 'It has functions that change fees or taxes. Any limit on them can’t be read from bytecode.', has('fees'))
  if (has('pausing').length) flag('caution', 'The contract can be paused', 'It has pause functions.', has('pausing'))
  if (has('funds').length) flag('caution', 'Funds can be moved out', 'It has functions that look like withdrawals.', has('funds'))
  if (opcodes.selfdestruct) flag('high', 'Can self-destruct', 'The bytecode contains SELFDESTRUCT.')
  if (opcodes.delegatecall && !proxy?.isProxy) flag('caution', 'Runs outside code (delegatecall)', 'The bytecode contains DELEGATECALL, so it can run another contract’s code in its own storage.')
  if (owner) flag('info', owner === '0x0000000000000000000000000000000000000000' ? 'Ownership has been renounced' : 'Current owner on Base', owner === '0x0000000000000000000000000000000000000000' ? 'owner() returns the zero address.' : 'owner() returns ' + owner + '.')
  const rank = {high: 0, caution: 1, info: 2}; flags.sort((a, b) => rank[a.level] - rank[b.level])
  const names = new Set(fns.map(f => f.name)), type = names.has('ownerOf') && names.has('tokenURI') ? 'ERC-721 NFT collection' : names.has('balanceOfBatch') ? 'ERC-1155 multi-token collection' : names.has('totalSupply') && names.has('balanceOf') && names.has('transfer') ? 'ERC-20 token' : 'smart contract'
  const label = name || 'This contract', highs = flags.filter(f => f.level === 'high')
  const summary = `${label} looks like ${/^[aeiou]/i.test(type) ? 'an' : 'a'} ${type}, read from ${size ? size.toLocaleString('en-US') + ' bytes of ' : ''}unverified bytecode. ${fns.length} of its ${signatures.length} functions were named${unknown.length ? ', ' + unknown.length + ' are unknown' : ''}. ` + (highs.length ? 'Biggest things to know: ' + highs.map(f => f.title.toLowerCase()).join('; ') + '.' : 'No major risk patterns were found, but without source code that is a weak signal.')
  const ORDER = ['upgrade', 'control', 'mint', 'burn', 'fees', 'lists', 'trading', 'limits', 'pausing', 'funds', 'settings', 'transfers', 'approvals', 'payments', 'setup', 'other', 'read']
  fns.sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category) || a.name.localeCompare(b.name))
  for (const u of unknown) fns.push({name: u, from: 'bytecode', params: [], mutability: 'unknown', category: 'other', does: 'Unknown function: its selector isn’t in the public signature database.', who: [], notes: [], refuses: [], code: ''})
  return {ok: true, bytecode: true, name: label, others: [], type, summary, flags, functions: fns, contracts: [], files: 0}
}
