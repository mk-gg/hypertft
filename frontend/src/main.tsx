import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { RosterProvider } from '@/lib/roster'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <RosterProvider>
        <App />
      </RosterProvider>
    </BrowserRouter>
  </StrictMode>,
)
