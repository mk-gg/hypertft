import { Navigate, Route, Routes } from 'react-router-dom'
import { Header } from '@/components/Header'
import { SetNotice } from '@/components/SetNotice'
import { TierList } from '@/pages/TierList'
import { Builder } from '@/pages/Builder'

export default function App() {
  return (
    <div className="min-h-dvh">
      <Header />
      <SetNotice />
      <Routes>
        <Route path="/" element={<TierList />} />
        <Route path="/tierlist/*" element={<Navigate to="/" replace />} />
        <Route path="/builder" element={<Builder />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <footer className="mx-auto max-w-6xl px-4 pb-10 text-xs text-muted">
        HyperTFT isn’t endorsed by Riot Games. Data from ranked matches.
      </footer>
    </div>
  )
}
