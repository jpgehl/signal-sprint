export type SoundName = 'move' | 'gate' | 'miss' | 'bonus' | 'countdown' | 'go' | 'finish' | 'finishGate' | 'overdrive' | 'record' | 'overtake' | 'leadLost'

let audioContext: AudioContext | null = null
let muted = false

export function initializeSound(): void {
  if (typeof window === 'undefined' || !window.AudioContext) return

  try {
    audioContext ??= new window.AudioContext()
    if (audioContext.state === 'suspended') void audioContext.resume()
  } catch {
    audioContext = null
  }
}

export function setSoundMuted(value: boolean): void {
  muted = value
}

function tone(frequency: number, duration: number, delay = 0, waveform: OscillatorType = 'sine', volume = 0.06): void {
  if (!audioContext || muted) return

  const startAt = audioContext.currentTime + delay
  const oscillator = audioContext.createOscillator()
  const gain = audioContext.createGain()
  oscillator.type = waveform
  oscillator.frequency.setValueAtTime(frequency, startAt)
  gain.gain.setValueAtTime(volume, startAt)
  gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration)
  oscillator.connect(gain)
  gain.connect(audioContext.destination)
  oscillator.start(startAt)
  oscillator.stop(startAt + duration)
}

function sweep(startFrequency: number, endFrequency: number, duration: number, waveform: OscillatorType, volume: number): void {
  if (!audioContext || muted) return

  const startAt = audioContext.currentTime
  const oscillator = audioContext.createOscillator()
  const gain = audioContext.createGain()
  oscillator.type = waveform
  oscillator.frequency.setValueAtTime(startFrequency, startAt)
  oscillator.frequency.exponentialRampToValueAtTime(endFrequency, startAt + duration)
  gain.gain.setValueAtTime(volume, startAt)
  gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration)
  oscillator.connect(gain)
  gain.connect(audioContext.destination)
  oscillator.start(startAt)
  oscillator.stop(startAt + duration)
}

export function playSound(name: SoundName, combo = 0, overdrive = false): void {
  if (muted || !audioContext) return

  const pitch = overdrive ? 1.18 : 1
  const volume = overdrive ? 1.25 : 1
  switch (name) {
    case 'move':
      tone(280 * pitch, 0.045, 0, 'triangle', 0.035 * volume)
      break
    case 'gate':
      tone((560 + Math.min(combo, 8) * 55) * pitch, 0.11, 0, 'triangle', 0.06 * volume)
      tone((840 + Math.min(combo, 8) * 45) * pitch, 0.12, 0.055, 'sine', 0.045 * volume)
      break
    case 'miss':
      tone(180 * pitch, 0.18, 0, 'sawtooth', 0.045 * volume)
      tone(120 * pitch, 0.2, 0.07, 'triangle', 0.035 * volume)
      break
    case 'bonus':
      tone(740 * pitch, 0.11, 0, 'sine', 0.06 * volume)
      tone(1_110 * pitch, 0.16, 0.08, 'sine', 0.05 * volume)
      break
    case 'countdown':
      tone(520, 0.09, 0, 'square', 0.035)
      break
    case 'go':
      tone(660, 0.12, 0, 'triangle')
      tone(990, 0.22, 0.08, 'sine')
      break
    case 'finish':
      tone(520, 0.2, 0, 'triangle')
      tone(780, 0.28, 0.14, 'sine')
      break
    case 'finishGate':
      sweep(300, 1_500, 0.42, 'triangle', 0.065)
      tone(880, 0.22, 0.12, 'sine', 0.06)
      tone(1_320, 0.36, 0.24, 'sine', 0.055)
      break
    case 'overdrive':
      sweep(180, 660, 0.38, 'sawtooth', 0.045)
      tone(440, 0.2, 0.1, 'triangle', 0.055)
      tone(660, 0.28, 0.23, 'sine', 0.06)
      break
    case 'record':
      tone(660, 0.18, 0, 'triangle')
      tone(880, 0.18, 0.12, 'triangle')
      tone(1_100, 0.34, 0.24, 'sine')
      break
    case 'overtake':
      sweep(180, 1_200, 0.34, 'sawtooth', 0.045)
      tone(660, 0.12, 0.12, 'triangle', 0.05)
      tone(990, 0.14, 0.21, 'sine', 0.055)
      tone(1_320, 0.2, 0.3, 'sine', 0.05)
      break
    case 'leadLost':
      tone(360, 0.12, 0, 'triangle')
      tone(220, 0.2, 0.1, 'sawtooth', 0.035)
      break
  }
}