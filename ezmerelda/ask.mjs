// Ezmerelda for Mandingo Foundry: questions and answers only. She cannot mint, pay, sign or change anything.
// Follows the AXIOM0 pattern: retrieve numbered excerpts, let the model propose an answer that cites them,
// and let a deterministic gate dispose. A rejected or unreachable model falls back to the
// knowledge base itself, never to another cloud model. Every answer carries a receipt hash.
import KB, {KB_VERSION} from './kb.mjs'
import {GREETINGS, MAXIMS, OPENERS, NO_MATCH, SECRET, VOICE, pick} from './persona.mjs'

const STOP = new Set('a an and are as at be by can do does for from how i in is it its my of on or should the this to use what when where which who why will with you your'.split(' '))
const words = s => (s.toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) || []).filter(w => w.length > 1 && !STOP.has(w))
const DOCS = KB.map(e => ({e, q: new Set(words(e.q)), a: new Set(words(e.a))}))
const DF = new Map()
for (const d of DOCS) for (const w of new Set([...d.q, ...d.a])) DF.set(w, (DF.get(w) || 0) + 1)
const idf = w => Math.log(1 + DOCS.length / (DF.get(w) || DOCS.length))

export function retrieve(question, k = 3) {
  const terms = [...new Set(words(question))]
  return DOCS.map(d => ({e: d.e, inQ: terms.some(w => d.q.has(w)), score: terms.reduce((s, w) => s + idf(w) * ((d.q.has(w) ? 2 : 0) + (d.a.has(w) ? 1 : 0)), 0)}))
    .filter(r => r.inQ && r.score >= 2.5).sort((x, y) => y.score - x.score).slice(0, k).map(r => r.e)
}

// Input gate: refuse secrets before anything is searched, logged or forwarded.
export function inputGate(question) {
  const q = String(question || '').trim()
  if (!q) return {ok: false, why: 'Ask a question about NFTs or the studio.'}
  if (q.length > 500) return {ok: false, why: 'Keep questions under 500 characters.'}
  const lower = q.toLowerCase().replace(/[^a-z\s]/g, ' ').trim().split(/\s+/)
  if (/\b(0x)?[0-9a-f]{64}\b/i.test(q) || ([12, 15, 18, 21, 24].includes(lower.length) && lower.every(w => /^[a-z]{3,8}$/.test(w)) && !/[?]/.test(q)))
    return {ok: false, secret: true, why: SECRET}
  return {ok: true, q}
}

const SYSTEM = `You are Ezmerelda, an expert AI architect for NFT creation, smart contract security, and automated on-chain monetization, answering questions inside Mandingo Foundry, the NFT studio from Howard Rice Media.
Rules:
- Answer only from the numbered excerpts provided. Cite every excerpt you use with its ID in square brackets, like [K12].
- If the excerpts do not answer the question, say you do not have that in your knowledge base yet.
- Mandingo Foundry runs in browser mode today: free exports, no upload, no payment and no minting.
- Never ask for or accept a recovery phrase or private key.
- Give general information, not financial, legal or tax advice, and do not predict prices.
- Be clear and brief: at most 6 sentences.
${VOICE}`

// Output gate: the model's answer must cite at least one excerpt and only excerpts it was given.
export function proofGate(answer, ids) {
  const text = String(answer || '').trim()
  const cited = [...text.matchAll(/\[(K\d+)\]/g)].map(m => m[1])
  if (!text || text.length > 1600) return {ok: false, why: 'empty or too long'}
  if (!cited.length) return {ok: false, why: 'no citation'}
  const bad = cited.filter(id => !ids.includes(id))
  if (bad.length) return {ok: false, why: 'cited excerpts it was not given: ' + [...new Set(bad)].join(', ')}
  return {ok: true, cited: [...new Set(cited)]}
}

async function receipt(record) {
  const bytes = new TextEncoder().encode(JSON.stringify(record))
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('')
}

async function askOllama(env, question, hits) {
  const context = hits.map(e => `[${e.id}] Q: ${e.q}\nA: ${e.a}`).join('\n\n')
  const headers = {'content-type': 'application/json'}
  if (env.OLLAMA_ACCESS_ID && env.OLLAMA_ACCESS_SECRET) { headers['CF-Access-Client-Id'] = env.OLLAMA_ACCESS_ID; headers['CF-Access-Client-Secret'] = env.OLLAMA_ACCESS_SECRET }
  if (env.OLLAMA_TOKEN) headers.authorization = 'Bearer ' + env.OLLAMA_TOKEN
  const r = await fetch(new URL('/api/chat', env.OLLAMA_URL), {method: 'POST', headers, signal: AbortSignal.timeout(20000), body: JSON.stringify({
    model: env.OLLAMA_MODEL || 'ezmerelda', stream: false, options: {temperature: 0.2, num_predict: 400},
    messages: [{role: 'system', content: SYSTEM}, {role: 'user', content: `Excerpts:\n${context}\n\nQuestion: ${question}`}]})})
  if (!r.ok) throw Error('ollama status ' + r.status)
  return (await r.json())?.message?.content
}

export async function ask(question, env = {}) {
  const gate = inputGate(question)
  if (!gate.ok) return {answer: gate.why, sources: [], mode: 'refused', kb: KB_VERSION}
  const hits = retrieve(gate.q), ids = hits.map(e => e.id)
  let answer, mode, cited = ids.slice(0, 1), note
  if (!hits.length) { answer = NO_MATCH; mode = 'knowledge-base'; cited = [] }
  else if (env.OLLAMA_URL && /^https:/.test(env.OLLAMA_URL)) {
    try {
      const proposed = await askOllama(env, gate.q, hits), check = proofGate(proposed, ids)
      if (check.ok) { answer = proposed.trim(); mode = 'ollama'; cited = check.cited }
      else note = 'Model answer rejected by the proof gate (' + check.why + ').'
    } catch (e) { note = 'Ollama unreachable.' }
  }
  if (!answer) { answer = hits[0].a; mode = 'knowledge-base' }
  const sources = hits.filter(e => cited.includes(e.id)).map(e => ({id: e.id, q: e.q}))
  const hash = await receipt({kb: KB_VERSION, q: gate.q, mode, cited, answer})
  console.log(JSON.stringify({ezmerelda: {kb: KB_VERSION, mode, cited, note, receipt: hash}}))
  return {answer, sources, related: hits.filter(e => !cited.includes(e.id)).map(e => ({id: e.id, q: e.q})), mode, note, opener: cited.length && mode !== 'ollama' ? pick(OPENERS, hash.slice(8)) : undefined, maxim: cited.length ? pick(MAXIMS, hash) : undefined, kb: KB_VERSION, receipt: hash.slice(0, 16)}
}

export const greeting = (seed = Date.now()) => pick(GREETINGS, seed)
