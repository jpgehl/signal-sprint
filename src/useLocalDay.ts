import { useEffect, useState } from 'react'
import { msUntilNextLocalDay } from './leaderboard'

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function useCurrentLocalDay(): Date {
  const [today, setToday] = useState(() => new Date())

  useEffect(() => {
    let midnightTimer = 0

    const scheduleMidnightRefresh = () => {
      window.clearTimeout(midnightTimer)
      midnightTimer = window.setTimeout(() => {
        setToday(new Date())
        scheduleMidnightRefresh()
      }, msUntilNextLocalDay(new Date()) + 25)
    }

    const refreshIfDateChanged = () => {
      const now = new Date()
      setToday((current) => localDateKey(current) === localDateKey(now) ? current : now)
      scheduleMidnightRefresh()
    }

    scheduleMidnightRefresh()
    const interval = window.setInterval(refreshIfDateChanged, 60_000)
    document.addEventListener('visibilitychange', refreshIfDateChanged)

    return () => {
      window.clearTimeout(midnightTimer)
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshIfDateChanged)
    }
  }, [])

  return today
}