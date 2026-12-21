import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource/dm-mono/400.css'
import '@fontsource/dm-mono/500.css'
import '@fontsource/space-grotesk/400.css'
import '@fontsource/space-grotesk/500.css'
import '@fontsource/space-grotesk/600.css'
import '@fontsource/space-grotesk/700.css'
import App from './App'
import { OrganizerPanel, SpectatorDisplay } from './Leaderboard.tsx'
import './styles.css'

const view = new URLSearchParams(window.location.search).get('view')
const Screen = view === 'spectator' ? SpectatorDisplay : view === 'organizer' ? OrganizerPanel : App

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Screen />
  </React.StrictMode>,
)