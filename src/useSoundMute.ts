import { useCallback, useEffect, useState } from 'react'
import { isEditableTarget } from './input'
import { loadMuted, saveMuted } from './records'
import { setSoundMuted } from './sound'

export function useSoundMute() {
  const [muted, setMuted] = useState(loadMuted)

  const toggleMute = useCallback(() => {
    setMuted((previous) => {
      const next = !previous
      setSoundMuted(next)
      saveMuted(next)
      return next
    })
  }, [])

  useEffect(() => {
    const handleMuteKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'm' && !event.repeat
        && !event.ctrlKey && !event.metaKey && !event.altKey
        && !isEditableTarget(event.target)) toggleMute()
    }
    window.addEventListener('keydown', handleMuteKey)
    return () => window.removeEventListener('keydown', handleMuteKey)
  }, [toggleMute])

  useEffect(() => setSoundMuted(muted), [muted])

  return { muted, toggleMute }
}