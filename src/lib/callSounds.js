// Generates call sounds via Web Audio API — no external files needed

let ctx = null
function getCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)()
  return ctx
}

// Plays a repeating pattern; returns a stop function
function playTone(freqs, pattern, volume = 0.3) {
  const ac = getCtx()
  let stopped = false
  let timeouts = []

  function cycle() {
    if (stopped) return
    let t = ac.currentTime
    pattern.forEach(({ freq: fOverride, dur, gap }) => {
      if (stopped) return
      const osc = ac.createOscillator()
      const gain = ac.createGain()
      osc.connect(gain)
      gain.connect(ac.destination)
      osc.frequency.value = fOverride || freqs[0]
      gain.gain.setValueAtTime(volume, t)
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur)
      osc.start(t)
      osc.stop(t + dur)
      t += dur + gap
    })
    const total = pattern.reduce((s, p) => s + p.dur + p.gap, 0)
    const id = setTimeout(cycle, total * 1000)
    timeouts.push(id)
  }

  cycle()
  return () => {
    stopped = true
    timeouts.forEach(clearTimeout)
  }
}

// Outgoing dial tone — classic double-beep like Teams/WhatsApp
export function playDialTone() {
  return playTone([440], [
    { dur: 0.4, gap: 0.2 },
    { dur: 0.4, gap: 1.2 },
  ], 0.2)
}

// Incoming ring — ascending two-tone like a phone ring
export function playRingTone() {
  const ac = getCtx()
  let stopped = false
  let timeouts = []

  function ring() {
    if (stopped) return
    const pairs = [[480, 620], [480, 620]]
    let t = ac.currentTime
    pairs.forEach(([f1, f2]) => {
      ;[f1, f2].forEach(freq => {
        const osc = ac.createOscillator()
        const gain = ac.createGain()
        osc.connect(gain)
        gain.connect(ac.destination)
        osc.frequency.value = freq
        gain.gain.setValueAtTime(0.25, t)
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3)
        osc.start(t)
        osc.stop(t + 0.3)
        t += 0.35
      })
      t += 0.1
    })
    const id = setTimeout(ring, 2200)
    timeouts.push(id)
  }

  ring()
  return () => {
    stopped = true
    timeouts.forEach(clearTimeout)
  }
}

// Call connected — short ascending chime (Teams-style)
export function playConnectedSound() {
  const ac = getCtx()
  const notes = [523, 659, 784] // C5 E5 G5
  let t = ac.currentTime
  notes.forEach(freq => {
    const osc = ac.createOscillator()
    const gain = ac.createGain()
    osc.connect(gain)
    gain.connect(ac.destination)
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.2, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18)
    osc.start(t)
    osc.stop(t + 0.18)
    t += 0.12
  })
}

// Call ended — descending two-tone
export function playEndSound() {
  const ac = getCtx()
  const notes = [784, 523]
  let t = ac.currentTime
  notes.forEach(freq => {
    const osc = ac.createOscillator()
    const gain = ac.createGain()
    osc.connect(gain)
    gain.connect(ac.destination)
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.2, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2)
    osc.start(t)
    osc.stop(t + 0.2)
    t += 0.15
  })
}
