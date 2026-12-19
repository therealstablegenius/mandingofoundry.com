// The decoder report as an email-safe HTML document and as plain text, with the Howard Rice Media ad.
// One template for the download, the "Email me" draft and, once enabled, the email sent from the Foundry.

export const HRM_AD = {
  headline: 'We build what we broadcast.',
  sub: 'Radio, news and technology from Kansas City, built from the ground up.',
  body: 'Howard Rice Media runs Blueback Radio, Blueback World News and Blueback Broadcast, and builds the tools behind them: ELI for beats and music video, Say the Name for people who have trouble speaking, and Mandingo Foundry for art and music NFTs. Ezmerelda, our native intelligence, answers your questions and shows her sources.',
  offer: 'Turn your art or your songs into NFT-ready files, free, at mandingofoundry.com.',
  motto: 'Policies not personalities. Education not agitation. Solutions not sensationalism.',
  link: 'https://therealhowardrice.cricket'
}
export const DISCLAIMER = 'An automated plain-language reading of the contract’s code, not a security audit or financial advice. Check with a professional before you rely on it to send money.'

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]))
const LEVEL = {high: ['High', '#b42318', '#fef3f2'], caution: ['Caution', '#b54708', '#fffaeb'], info: ['Info', '#175cd3', '#eff8ff']}
const CAT = {upgrade: 'Changing the code', control: 'Control and ownership', mint: 'Creating tokens', burn: 'Destroying tokens', fees: 'Fees', lists: 'Address lists', trading: 'Trading switch', limits: 'Limits', pausing: 'Pausing', funds: 'Moving funds out', settings: 'Settings', transfers: 'Transfers', approvals: 'Approvals', payments: 'Payments', setup: 'Setup', other: 'Other actions', read: 'Read-only'}

export function reportHTML(r, meta = {}) {
  const groups = {}
  for (const f of r.functions) (groups[f.category] ||= []).push(f)
  const where = meta.address ? `<p style="margin:4px 0 0;color:#475467;font-size:14px">Base · <a href="https://basescan.org/address/${esc(meta.address)}" style="color:#7a5c00">${esc(meta.address)}</a>${meta.proxy?.isProxy ? ' · proxy, logic in ' + esc(meta.proxy.implementations?.[0]?.name || 'another contract') : ''}${meta.verifiedBy ? ' · source verified on ' + esc(meta.verifiedBy) : ''}</p>` : `<p style="margin:4px 0 0;color:#475467;font-size:14px">Uploaded source · ${esc(r.files)} file${r.files === 1 ? '' : 's'}</p>`
  const flags = r.flags.map(f => { const [label, color, bg] = LEVEL[f.level]; return `<tr><td style="padding:10px 12px;background:${bg};border-left:4px solid ${color};border-radius:6px"><b style="color:${color}">${label} · ${esc(f.title)}</b><br><span style="color:#344054;font-size:14px">${esc(f.detail)}${f.functions.length ? ' <i>(' + f.functions.map(esc).join(', ') + ')</i>' : ''}</span></td></tr><tr><td style="height:8px"></td></tr>` }).join('')
  const sections = Object.keys(CAT).filter(k => groups[k]).map(k => k === 'read'
    ? `<h3 style="font-size:16px;margin:22px 0 6px;color:#101828">${CAT[k]}</h3><p style="margin:0;color:#475467;font-size:14px">${groups[k].map(f => esc(f.name)).join(', ')}</p>`
    : `<h3 style="font-size:16px;margin:22px 0 6px;color:#101828">${CAT[k]}</h3>` + groups[k].map(f => `<p style="margin:0 0 10px;font-size:14px;color:#344054"><code style="background:#f2f4f7;padding:2px 6px;border-radius:4px;color:#101828">${esc(f.name)}</code> · <b>${esc(f.who.join(', ') || 'anyone')}</b><br>${esc(f.does)}${f.notes.length ? ' <span style="color:#667085">(' + f.notes.map(esc).join(', ') + ')</span>' : ''}${f.refuses.length ? '<br><span style="color:#667085">Refuses: ' + f.refuses.map(esc).join('; ') + '</span>' : ''}</p>`).join('')).join('')
  const ai = meta.ai ? `<p style="margin:16px 0 0;padding:14px;background:#f9f5e8;border-radius:8px;font-size:15px;color:#101828;line-height:1.55"><b>In plain words</b><br>${esc(meta.ai).replace(/`([^`<]+)`/g, '<code style="background:#efe6c8;padding:1px 5px;border-radius:4px">$1</code>')}<br><span style="font-size:12px;color:#667085">Written by AI from the decoded facts and checked: it may only name functions that exist in this contract.</span></p>` : ''
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(r.name)} · Contract report</title></head>
<body style="margin:0;background:#f4f1ea;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#0b0b0e;padding:18px 24px;color:#f5d77b;font-size:13px;letter-spacing:.12em;font-weight:bold">MANDINGO FOUNDRY · CONTRACT DECODER</td></tr>
<tr><td style="padding:24px"><h1 style="margin:0;font-size:26px;color:#101828">${esc(r.name)}</h1>${where}
<p style="margin:16px 0 0;font-size:15px;color:#101828;line-height:1.55">${esc(r.summary)}</p>${ai}
<h2 style="font-size:18px;margin:24px 0 10px;color:#101828">What to watch</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${flags}</table>
<h2 style="font-size:18px;margin:24px 0 4px;color:#101828">Every function, explained</h2>${sections}
<p style="margin:24px 0 0;font-size:12px;color:#667085">${esc(DISCLAIMER)} Decoded ${esc(meta.when || new Date().toISOString().slice(0, 10))} at mandingofoundry.com/decoder.html.</p></td></tr>
<tr><td style="background:#0b0b0e;padding:24px;color:#e9e3d2"><p style="margin:0;font-size:12px;letter-spacing:.12em;color:#d4af37;font-weight:bold">FROM HOWARD RICE MEDIA</p>
<p style="margin:8px 0 4px;font-size:22px;font-family:Georgia,serif;color:#f5d77b">${esc(HRM_AD.headline)}</p><p style="margin:0 0 10px;font-size:14px;color:#cfc8b8">${esc(HRM_AD.sub)}</p>
<p style="margin:0 0 10px;font-size:14px;line-height:1.55">${esc(HRM_AD.body)}</p><p style="margin:0 0 12px;font-size:14px"><b>${esc(HRM_AD.offer)}</b></p>
<p style="margin:0"><a href="${HRM_AD.link}" style="display:inline-block;background:#d4af37;color:#0b0b0e;text-decoration:none;font-weight:bold;padding:10px 16px;border-radius:8px">Explore Howard Rice Media</a></p>
<p style="margin:12px 0 0;font-size:12px;color:#a39c8c">${esc(HRM_AD.motto)}</p>${meta.requested ? '<p style="margin:12px 0 0;font-size:11px;color:#8a8475">You received this because this report was requested at mandingofoundry.com. If that wasn’t you, ignore this email.</p>' : ''}</td></tr>
</table></td></tr></table></body></html>`
}

export function reportText(r, meta = {}, max = 1800) {
  const lines = [`Contract report: ${r.name}`, meta.address ? `Base · ${meta.address}` : 'Uploaded source', '', r.summary]
  if (meta.ai) lines.push('', 'In plain words: ' + meta.ai.replace(/`/g, ''))
  if (r.flags.length) lines.push('', 'What to watch:', ...r.flags.map(f => `- ${f.level.toUpperCase()}: ${f.title}${f.functions.length ? ' (' + f.functions.join(', ') + ')' : ''}`))
  const ad = ['', '— From Howard Rice Media —', HRM_AD.headline, HRM_AD.sub, HRM_AD.offer, HRM_AD.link, '', DISCLAIMER]
  let text = lines.join('\n')
  const room = max - ad.join('\n').length - 80
  if (text.length > room) text = text.slice(0, room) + '…\n(Full report: download it from the Contract Decoder.)'
  return text + '\n' + ad.join('\n')
}
