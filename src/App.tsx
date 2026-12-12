import { lazy, Suspense, useEffect, useState } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import Dashboard from './pages/Dashboard'
import { ensureSeeded } from './db/seed'
import { resolvedDark, useSettings } from './store/settings'
import { setupDesktop } from './lib/desktop'

const Study = lazy(() => import('./pages/Study'))
const Library = lazy(() => import('./pages/Library'))
const Deck = lazy(() => import('./pages/Deck'))
const CardEditor = lazy(() => import('./pages/CardEditor'))
const AddCards = lazy(() => import('./pages/AddCards'))
const Garden = lazy(() => import('./pages/Garden'))
const Planner = lazy(() => import('./pages/Planner'))
const Insights = lazy(() => import('./pages/Insights'))
const Settings = lazy(() => import('./pages/Settings'))
const Inbox = lazy(() => import('./pages/Inbox'))
const Connections = lazy(() => import('./pages/Connections'))
const PracticeHub = lazy(() => import('./pages/Practice').then((m) => ({ default: m.PracticeHub })))
const Quiz = lazy(() => import('./pages/Practice').then((m) => ({ default: m.Quiz })))
const Match = lazy(() => import('./pages/Practice').then((m) => ({ default: m.Match })))
const Spell = lazy(() => import('./pages/Practice').then((m) => ({ default: m.Spell })))
const ExamsHub = lazy(() => import('./pages/Exams').then((m) => ({ default: m.ExamsHub })))
const ExamRun = lazy(() => import('./pages/Exams').then((m) => ({ default: m.ExamRun })))

function useAppearance() {
  const { theme, mode, motion, density, readSize } = useSettings()
  const [sysDark, setSysDark] = useState(() => resolvedDark('system'))
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    const on = () => setSysDark(mq.matches)
    mq?.addEventListener('change', on)
    return () => mq?.removeEventListener('change', on)
  }, [])
  useEffect(() => {
    const dark = theme === 'system' ? sysDark : theme === 'dark'
    document.documentElement.classList.toggle('dark', dark)
    document.body.className = [mode, `density-${density}`, motion === 'off' ? 'no-motion' : ''].join(' ')
    document.documentElement.style.setProperty('--read-size', `${readSize}px`)
  }, [theme, sysDark, mode, motion, density, readSize])
}

export default function App() {
  const [ready, setReady] = useState(false)
  useAppearance()
  useEffect(() => {
    ensureSeeded().finally(() => setReady(true))
    setupDesktop()
  }, [])
  if (!ready) return null
  return (
    <HashRouter>
      <Suspense fallback={null}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="library" element={<Library />} />
            <Route path="deck/:id" element={<Deck />} />
            <Route path="card/:id" element={<CardEditor />} />
            <Route path="add" element={<AddCards />} />
            <Route path="practice" element={<PracticeHub />} />
            <Route path="practice/quiz" element={<Quiz />} />
            <Route path="practice/match" element={<Match />} />
            <Route path="practice/spell" element={<Spell />} />
            <Route path="exams" element={<ExamsHub />} />
            <Route path="exams/run" element={<ExamRun />} />
            <Route path="garden" element={<Garden />} />
            <Route path="planner" element={<Planner />} />
            <Route path="insights" element={<Insights />} />
            <Route path="settings" element={<Settings />} />
            <Route path="inbox" element={<Inbox />} />
            <Route path="connections" element={<Connections />} />
            <Route path="study" element={<Study />} />
            <Route path="*" element={<Dashboard />} />
          </Route>
        </Routes>
      </Suspense>
    </HashRouter>
  )
}
