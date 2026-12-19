import {analyze, analyzeBytecode, facts} from './analyze.js'
import {reportHTML, reportText, HRM_AD, DISCLAIMER} from './report.js'

const $ = s => document.querySelector(s)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]))
const CAT = {upgrade: 'Changing the code', control: 'Control and ownership', mint: 'Creating tokens', burn: 'Destroying tokens', fees: 'Fees', lists: 'Address lists', trading: 'Trading switch', limits: 'Limits', pausing: 'Pausing', funds: 'Moving funds out', settings: 'Settings', transfers: 'Transfers', approvals: 'Approvals', payments: 'Payments', setup: 'Setup', other: 'Other actions', read: 'Read-only'}
const LEVEL = {high: 'High', caution: 'Caution', info: 'Info'}
let current = null // {look, report, meta}
const emailMode = fetch('/api/decode/email').then(r => r.json()).then(j => j.mode).catch(() => 'mailto')

const status = (msg, err) => { const s = $('#status'); s.textContent = msg; s.classList.toggle('err', !!err) }
function setMode(file) {
  $('#tab-addr').setAttribute('aria-selected', !file); $('#tab-file').setAttribute('aria-selected', file)
  $('#by-addr').hidden = file; $('#by-file').hidden = !file; status('')
}
$('#tab-addr').onclick = () => setMode(false); $('#tab-file').onclick = () => setMode(true)

$('#ad').innerHTML = `<div class=kicker>FROM HOWARD RICE MEDIA · INCLUDED IN EVERY REPORT EMAIL</div><h3>${esc(HRM_AD.headline)}</h3><p>${esc(HRM_AD.sub)}</p><p>${esc(HRM_AD.body)}</p><p><b>${esc(HRM_AD.offer)}</b></p><a class=act href="${HRM_AD.link}" target=_blank rel=noopener>Explore Howard Rice Media</a><small>${esc(HRM_AD.motto)}</small>`
$('#disc').textContent = DISCLAIMER

// ---- by address ----
async function byAddress(address) {
  address = address.trim()
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) return status('That isn’t a contract address. It should be 0x followed by 40 letters and numbers.', true)
  $('#go').disabled = true; status('Reading the contract on Base…')
  try {
    const r = await fetch('/api/decode/source?address=' + address), look = await r.json()
    if (!look.ok) throw new Error(look.error || 'The lookup failed.')
    status(look.mode === 'bytecode' ? 'No published source, so reading the bytecode…' : 'Explaining ' + Object.keys(look.sources).length + ' source files…')
    show(look)
    history.replaceState(null, '', '#' + address)
  } catch (e) { status(e.message || 'The lookup failed. Try again.', true) } finally { $('#go').disabled = false }
}
$('#by-addr').onsubmit = e => { e.preventDefault(); byAddress($('#addr').value) }
document.querySelectorAll('[data-try]').forEach(b => b.onclick = () => { setMode(false); $('#addr').value = b.dataset.try; byAddress(b.dataset.try) })

// ---- by upload ----
let picked = []
const readFiles = async list => {
  const sources = {}
  for (const f of list) {
    if (f.size > 2_000_000) throw new Error(f.name + ' is larger than 2 MB.')
    const text = await f.text()
    if (/\.json$/i.test(f.name)) { let j; try { j = JSON.parse(text) } catch { throw new Error(f.name + ' isn’t valid JSON.') } const src = j.sources || j.input?.sources; if (!src) throw new Error(f.name + ' has no "sources". Use a Solidity standard-JSON input.'); for (const [p, v] of Object.entries(src)) if (typeof v?.content === 'string') sources[p] = v.content }
    else sources[f.webkitRelativePath || f.name] = text
  }
  return sources
}
const pick = files => { picked = [...files].filter(f => /\.(sol|json)$/i.test(f.name)); $('#gofile').disabled = !picked.length; status(picked.length ? picked.length + ' file' + (picked.length > 1 ? 's' : '') + ' ready: ' + picked.map(f => f.name).join(', ') : 'Choose .sol or .json files.', !picked.length) }
$('#file').onchange = e => pick(e.target.files)
const drop = $('.drop')
drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over') })
drop.addEventListener('dragleave', () => drop.classList.remove('over'))
drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); pick(e.dataTransfer.files) })
$('#by-file').onsubmit = async e => {
  e.preventDefault()
  try { const sources = await readFiles(picked); if (!Object.keys(sources).length) throw new Error('No Solidity found in those files.'); show({ok: true, mode: 'source', sources}); history.replaceState(null, '', location.pathname) }
  catch (err) { status(err.message, true) }
}

// ---- render ----
function show(look, name) {
  const report = look.mode === 'bytecode' ? analyzeBytecode({...look, name: look.name}) : analyze(look.sources, {name: name || look.name, proxy: look.proxy, owner: look.owner})
  if (!report.ok) return status(report.error, true)
  const meta = {address: look.address, proxy: look.proxy, verifiedBy: look.verifiedBy}
  current = {look, report, meta}
  $('#rkind').textContent = report.type.toUpperCase()
  $('#rname').textContent = report.name
  $('#rwhere').innerHTML = look.address ? `Base · <a href="https://basescan.org/address/${esc(look.address)}" target=_blank rel=noopener>${esc(look.address)}</a>${look.proxy?.isProxy ? ' · proxy' + (look.proxy.implementations?.[0]?.name ? ', logic in ' + esc(look.proxy.implementations[0].name) : '') : ''} · ${look.mode === 'bytecode' ? 'unverified bytecode' : 'source verified on ' + esc(look.verifiedBy)}` : `Uploaded source · ${report.files} file${report.files === 1 ? '' : 's'}`
  const choices = [report.name, ...(report.others || [])]
  $('#otherwrap').hidden = choices.length < 2
  $('#other').innerHTML = choices.map(c => `<option${c === report.name ? ' selected' : ''}>${esc(c)}</option>`).join('')
  $('#other').onchange = e => show(look, e.target.value)
  $('#rsum').textContent = report.summary
  $('#flags').innerHTML = report.flags.map(f => `<div class="flag ${f.level}"><b>${LEVEL[f.level]} · ${esc(f.title)}</b><p>${esc(f.detail)}${f.functions.length ? ' <span class=fnl>(' + f.functions.map(esc).join(', ') + ')</span>' : ''}</p></div>`).join('')
  const groups = {}; for (const f of report.functions) (groups[f.category] ||= []).push(f)
  $('#fns').innerHTML = Object.keys(CAT).filter(k => groups[k]).map(k => k === 'read'
    ? `<div class=cat>${CAT[k]}</div><p class=reads>${groups[k].map(f => `<code>${esc(f.name)}</code>`).join(', ')}</p>`
    : `<div class=cat>${CAT[k]}</div>` + groups[k].map(f => `<details class=fn><summary><code>${esc(f.name)}(${esc(f.params.join(', '))})</code><span class=whotag>${esc(f.who.join(', ') || (report.bytecode ? 'unknown caller' : 'anyone'))}</span></summary><p>${esc(f.does)}</p>${f.notes.length ? `<p class=from>${f.notes.map(esc).join(' · ')}</p>` : ''}${f.refuses.length ? `<div class=rl>Refuses when</div><ul>${f.refuses.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}${f.from && f.from !== report.name && !report.bytecode ? `<p class=from>Defined in ${esc(f.from)}</p>` : ''}${f.code ? `<button type=button class=codebtn>Show the code</button><pre class=src hidden>${esc(f.code)}</pre>` : ''}</details>`).join('')).join('')
  $('#fns').querySelectorAll('.codebtn').forEach(b => b.onclick = () => { const p = b.nextElementSibling; p.hidden = !p.hidden; b.textContent = p.hidden ? 'Show the code' : 'Hide the code' })
  $('#ai').hidden = true; $('#mailnote').textContent = ''
  $('#out').hidden = false; status('')
  $('#rname').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start'})
  summarize(report)
}
async function summarize(report) {
  const mine = current
  try {
    const r = await fetch('/api/decode/summary', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({facts: facts(report)})})
    const {ai} = await r.json()
    if (ai && current === mine) { mine.meta.ai = ai; $('#aitext').innerHTML = esc(ai).replace(/`([^`<]+)`/g, '<code>$1</code>'); $('#ai').hidden = false }
  } catch {}
}

// ---- report: email + download ----
const fileName = () => (current.report.name.replace(/[^\w-]+/g, '-') || 'contract') + '-report.html'
$('#dl').onclick = () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([reportHTML(current.report, current.meta)], {type: 'text/html'})); a.download = fileName(); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}
$('#again').onclick = () => { $('#out').hidden = true; window.scrollTo({top: 0}); $('#addr').focus() }
$('#mailform').onsubmit = async e => {
  e.preventDefault()
  const to = $('#email').value.trim(), note = $('#mailnote'); if (!current) return
  note.textContent = 'Preparing your report…'
  if (await emailMode === 'send') try { // sends straight from mandingofoundry.com once email sending is switched on
    const r = await fetch('/api/decode/email', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({to, address: current.look.address, sources: current.look.address ? undefined : current.look.sources, turnstile: window.turnstileToken})})
    if (r.ok) { note.textContent = 'Sent. Check ' + to + ' in a minute, and your spam folder if it isn’t there.'; return }
    if (r.status !== 501) { const j = await r.json().catch(() => ({})); throw new Error(j.error || 'Sending failed.') }
  } catch (err) { if (err.message && !/Failed to fetch/.test(err.message)) { note.textContent = err.message; return } }
  const subject = `Contract report: ${current.report.name} · Mandingo Foundry`
  location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(reportText(current.report, current.meta))}`
  note.textContent = 'Your email app opened with the report written in. Press Send to get your copy. For the full report with every function, use Download report.'
}

// deep link: /decoder.html#0x…
const h = location.hash.slice(1); if (/^0x[0-9a-fA-F]{40}$/.test(h)) { $('#addr').value = h; byAddress(h) }
