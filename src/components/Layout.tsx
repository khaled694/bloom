import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { CalendarDays, ChartColumn, FileText, Flame, Inbox, LayoutGrid, Library, Moon, Play, Plug, Plus, Search, Settings as Cog, Sprout, Sun } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { startAutoSync } from '../lib/notion/service'
import { DOT, Logo } from './Art'
import { Toast } from './ui'
import { Overlays } from './Overlays'
import { useSubjects, useLogs } from '../hooks/data'
import { resolvedDark, useSettings } from '../store/settings'
import { useUI } from '../store/ui'
import { dayStart, DAY } from '../lib/dates'
import { dailyUpdateCheck, openExternal, type UpdateInfo } from '../lib/updates'

const NAV = [
  { to: '/', label: 'Overview', icon: LayoutGrid, end: true },
  { to: '/library', label: 'My library', icon: Library },
  { to: '/inbox', label: 'Inbox', icon: Inbox },
  { to: '/practice', label: 'Practice', icon: Play },
  { to: '/exams', label: 'Exams', icon: FileText },
  { to: '/planner', label: 'Study planner', icon: CalendarDays },
  { to: '/garden', label: 'Knowledge garden', icon: Sprout },
  { to: '/insights', label: 'Insights', icon: ChartColumn },
]

export function useStudyStreak(): number {
  const logs = useLogs()
  return useMemo(() => {
    if (!logs?.length) return 0
    const days = new Set(logs.map((l) => dayStart(l.reviewedAt)))
    let d = dayStart()
    if (!days.has(d)) d -= DAY
    let n = 0
    while (days.has(d)) { n++; d -= DAY }
    return n
  }, [logs])
}

export function Layout() {
  const subjects = useSubjects()
  const { theme, mode, set, sprout, name } = useSettings()
  const open = useUI((s) => s.open)
  const overlay = useUI((s) => s.overlay)
  const loc = useLocation()
  const streak = useStudyStreak()
  const dark = resolvedDark(theme)
  const immersive = loc.pathname.startsWith('/study') || loc.pathname.startsWith('/exams/run')
  const [update, setUpdate] = useState<UpdateInfo | null>(null)
  useEffect(() => { dailyUpdateCheck().then(setUpdate) }, [])
  useEffect(() => startAutoSync(() => useSettings.getState().notionAutoSync), [])
  const inboxCount = useLiveQuery(() => db.inbox.count(), [], 0)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && k === 'k') { e.preventDefault(); open('search') }
      else if ((e.ctrlKey || e.metaKey) && e.shiftKey && k === 'b') { e.preventDefault(); open('quickAdd', { quickText: '' }) }
      else if ((e.ctrlKey || e.metaKey) && e.shiftKey && k === 'n') { e.preventDefault(); open('create') }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (immersive) return (<><Outlet /><Overlays /><Toast /></>)

  return (
    <>
      <a href="#main" className="sr-only">Skip to content</a>
      <div className="layout">
        <aside className="side" aria-label="Sidebar">
          <Link to="/" className="brand" aria-label="Bloom home"><Logo /><div><strong>bloom.</strong><small>Where knowledge grows</small></div></Link>
          <div>
            <div className="navlabel">LEARNING SPACE</div>
            <nav className="nav" aria-label="Main">
              {NAV.map((n) => (
                <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive || (n.to === '/library' && loc.pathname.startsWith('/deck')) ? 'active' : '')}>
                  <n.icon size={19} strokeWidth={1.8} aria-hidden />{n.label}
                  {n.to === '/inbox' && inboxCount > 0 && <span className="navcount"><span className="sr-only">, </span>{inboxCount}<span className="sr-only"> waiting</span></span>}
                </NavLink>
              ))}
            </nav>
          </div>
          <div>
            <div className="navlabel">YOUR SUBJECTS</div>
            <nav className="nav" aria-label="Subjects">
              {subjects?.map((s) => (
                <NavLink key={s.id} to={`/deck/${s.id}`}><span className="dot" style={{ background: DOT[s.color] }} />{s.name}</NavLink>
              ))}
              <button className="link" style={{ padding: '8px 12px' }} onClick={() => open('newDeck')}><Plus size={16} />New subject</button>
            </nav>
          </div>
          <div className="side-bottom">
            <nav className="nav" aria-label="More">
              <NavLink to="/connections"><Plug size={19} strokeWidth={1.8} aria-hidden />Connections</NavLink>
              <NavLink to="/settings"><Cog size={19} strokeWidth={1.8} aria-hidden />Settings</NavLink>
            </nav>
            <div className="row" style={{ padding: '12px 8px 0' }}>
              <div className="avatar">{(name || 'K').slice(0, 1).toUpperCase()}</div>
              <div><strong style={{ fontSize: 12 }}>My workspace</strong><div className="muted small">Personal garden</div></div>
            </div>
          </div>
        </aside>
        <div className="main">
          <header className="topbar">
            <div className="row">
              <Link to="/" className="mobilebrand row" style={{ display: 'none', gap: 8, textDecoration: 'none' }} aria-label="Bloom home"><Logo size={32} /></Link>
              <button className="search" onClick={() => open('search')}><Search size={18} aria-hidden /><span>Search your knowledge</span><span className="small desktop-only" style={{ marginLeft: 'auto' }}>Ctrl K</span></button>
            </div>
            <div className="row" style={{ gap: 9 }}>
              <button className="iconbtn" aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => set({ theme: dark ? 'light' : 'dark' })}>{dark ? <Sun size={19} /> : <Moon size={19} />}</button>
              {streak > 0 && mode !== 'focus' && (
                <Link to="/insights" className="ghost desktop-only" title="Days in a row you studied. Missing a day never removes any progress."><Flame size={18} aria-hidden />{streak} {streak === 1 ? 'day' : 'days'}</Link>
              )}
              <button className="btn" onClick={() => open('create')}><Plus size={18} aria-hidden />Create</button>
            </div>
          </header>
          {update && (
            <div role="status" className="row wrap" style={{ margin: '14px 32px 0', padding: '12px 16px', borderRadius: 14, background: 'var(--mint)', gap: 10 }}>
              <strong className="grow">Bloom {update.version} is ready.</strong>
              <button className="btn" onClick={() => openExternal(update.url)}>Download update</button>
              <button className="link" onClick={() => openExternal(update.page)}>What’s new</button>
              <button className="iconbtn" aria-label="Dismiss update notice" onClick={() => setUpdate(null)}>✕</button>
            </div>
          )}
          <main id="main" className="content"><Outlet /></main>
        </div>
      </div>
      <nav className="mobile-nav" aria-label="Main">
        {[['/', 'Home', LayoutGrid], ['/library', 'Library', Library], ['/study', 'Study', Play], ['/planner', 'Plan', CalendarDays], ['/settings', 'More', Cog]].map(([to, label, Icon]) => {
          const I = Icon as typeof LayoutGrid
          return <NavLink key={to as string} to={to as string} end={to === '/'}><I size={20} aria-hidden />{label as string}</NavLink>
        })}
      </nav>
      {sprout && mode !== 'focus' && overlay !== 'sprout' && (
        <button className="companion" aria-label="Ask Sprout, your learning companion" onClick={() => open('sprout', { sproutContext: null })}><Sprout size={26} aria-hidden /></button>
      )}
      <Overlays />
      <Toast />
    </>
  )
}
