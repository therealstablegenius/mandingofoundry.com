// Offline checks for the Contract Decoder. No network: every fetch throws.
// Compiles fixture contracts, then tests the bytecode reader against their ABIs, proxy unwrapping,
// local-only signature names, the source analyzer, and the AI proof gate.
import fs from 'node:fs'; import path from 'node:path'; import {createRequire} from 'node:module'
globalThis.fetch = async u => { throw new Error('offline: ' + u) }
const require = createRequire(import.meta.url), solc = require('solc'), {id} = require('ethers')
const api = await import('../decoder-api.mjs'), {analyze, analyzeBytecode, facts} = await import('../public/decoder/analyze.js')
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)) }
const NM = path.resolve('node_modules') + '/', ty = i => i.type.startsWith('tuple') ? '(' + i.components.map(ty).join(',') + ')' + i.type.slice(5) : i.type, sig = f => `${f.name}(${f.inputs.map(ty).join(',')})`
const gather = e => { const s = {}, todo = [e]; while (todo.length) { const k = todo.pop(); if (s[k]) continue; s[k] = fs.readFileSync(k.startsWith('@') || k.startsWith('erc721a') ? NM + k : k, 'utf8'); for (const m of s[k].matchAll(/import\s+(?:[^"']*from\s+)?["']([^"']+)["']/g)) todo.push(m[1].startsWith('.') ? path.normalize(path.join(path.dirname(k), m[1])) : m[1]) } return s }
for (const [file, name] of [['fixtures/RiskyToken.sol', 'ShadyToken'], ['fixtures/FairToken.sol', 'FairToken'], ['fixtures/LayeredToken.sol', 'LayeredToken'], ['NFTStudioFactory.sol', 'Art721'], ['NFTStudioFactory.sol', 'NFTStudioFactory'], ['SaaSPaymentSplitter.sol', 'SaaSPaymentSplitter']]) {
  const sources = gather(file)
  const out = JSON.parse(solc.compile(JSON.stringify({language: 'Solidity', sources: Object.fromEntries(Object.entries(sources).map(([k, v]) => [k, {content: v}])), settings: {optimizer: {enabled: true, runs: 200}, viaIR: file.includes('NFT'), outputSelection: {[file]: {[name]: ['abi', 'evm.deployedBytecode.object']}}}}), {import: p => ({contents: fs.readFileSync(NM + p, 'utf8')})}))
  const c = out.contracts[file]?.[name]; if (!c) { ok(false, name + ' did not compile: ' + JSON.stringify(out.errors?.filter(e => e.severity === 'error')).slice(0, 300)); continue }
  const truth = c.abi.filter(x => x.type === 'function').map(f => id(sig(f)).slice(0, 10)).sort()
  const insp = api.inspectBytecode('0x' + c.evm.deployedBytecode.object), got = [...insp.selectors].sort()
  const missed = truth.filter(x => !got.includes(x)), extra = got.filter(x => !truth.includes(x))
  ok(!missed.length && !extra.length, `${name}: selectors missed ${missed} extra ${extra}`)
  const named = await api.names(insp.selectors, {remote: false}), rep = analyzeBytecode({signatures: named, opcodes: insp.opcodes, size: insp.size})
  ok(rep.ok && rep.flags[0], name + ' bytecode report')
  const src = analyze(sources, {name}); ok(src.ok && src.name === name, name + ' source report picks ' + src.name)
  console.log(`${name.padEnd(20)} ${String(insp.size).padStart(6)} B  ${got.length}/${truth.length} selectors, ${named.filter(n => !n.startsWith('0x')).length} named offline, ${src.flags.filter(f => f.level === 'high').length} high flags from source`)
}
const risky = analyze(gather('fixtures/RiskyToken.sol')), titles = risky.flags.map(f => f.title).join('|')
for (const t of ['no visible cap', 'blocked', 'switched on or off', 'Fees can be changed with no visible limit', 'paused']) ok(titles.includes(t), 'risky flag ' + t)
ok(!titles.includes('Unchecked external call'), 'checked call not flagged')
ok(analyze(gather('fixtures/FairToken.sol')).flags.some(f => f.title === 'No special owner powers found'), 'fair token has no owner powers')
const art = analyze(gather('NFTStudioFactory.sol'), {name: 'Art721'}).functions
ok(art.find(f => f.name === 'batchMint').who.includes('the minter'), 'access followed into internal helper')
ok(art.find(f => f.name === 'setMinter').category === 'control', 'setMinter controls who may mint')
const lay = analyze(gather('fixtures/LayeredToken.sol')), lf = n => lay.functions.find(f => f.name === n)
ok(lay.name === 'LayeredToken' && lay.type === 'ERC-20 token', 'layered token is read as ERC-20: ' + lay.type)
ok(lf('transfer')?.who.length === 0 && lf('balanceOf')?.category === 'read', 'interface declaration does not hide transfer/balanceOf')
ok(lf('mint')?.who.includes('approved minters'), 'allow-list modifier gates mint: ' + lf('mint')?.who)
ok(lf('removeMinter')?.category === 'control' && lf('configureMinter')?.category === 'control', 'minter management is control')
ok(lay.flags.some(f => f.title === 'Privileged minting' && f.functions.includes('mint')), 'mint flagged with its allowance as a limit')
ok(!lf('transfer').who.some(w => /balances/.test(w)), 'balances[msg.sender] is not an access check')
const clone = api.inspectBytecode('0x363d3d373d3d3d363d73' + 'be'.repeat(20) + '5af43d82803e903d91602b57fd5bf3')
ok(clone.proxy?.kind === 'EIP-1167' && clone.proxy.implementations[0].address === '0x' + 'be'.repeat(20), 'EIP-1167 clone')
const p1967 = api.inspectBytecode('0x6080', {implSlot: '0x' + '0'.repeat(24) + 'cd'.repeat(20), adminSlot: '0x' + '0'.repeat(64)})
ok(p1967.proxy?.kind === 'EIP-1967' && !p1967.proxy.admin, 'EIP-1967 slots')
ok(!api.inspectBytecode('0x').isContract, 'empty code is not a contract')
ok((await api.names(['0xa9059cbb', '0xdeadbeef'], {remote: true})).join() === 'transfer(address,uint256),0xdeadbeef', 'names survive no network')
const fx = facts(risky)
ok(api.proofGate('ShadyToken lets the owner call `mint` with no cap and `blacklist` any wallet, so holders depend on the owner.', fx), 'gate keeps grounded text')
ok(!api.proofGate('The owner can call `drainAll` to take every holder’s tokens at any moment without warning.', fx), 'gate drops invented function')
ok(!api.proofGate('This token is safe to hold and you should buy it before the price goes up again.', fx), 'gate drops verdicts')
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
