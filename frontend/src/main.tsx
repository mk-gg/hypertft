import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { RosterProvider } from '@/lib/roster'
import { UnitCardProvider } from '@/components/UnitCard'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <RosterProvider>
        <UnitCardProvider>
          <App />
        </UnitCardProvider>
      </RosterProvider>
    </BrowserRouter>
  </StrictMode>,
)
