// The crest forms once, then holds on the finished logo. Reduced motion: show the finished logo only.
const v = document.getElementById('crest'), replay = document.getElementById('replay')
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
if (still) { v.removeAttribute('autoplay'); v.preload = 'none'; replay.hidden = false }
else v.play().catch(() => { replay.hidden = false })
v.addEventListener('ended', () => { replay.hidden = false })
replay.addEventListener('click', () => { v.currentTime = 0; v.play(); replay.hidden = true })
