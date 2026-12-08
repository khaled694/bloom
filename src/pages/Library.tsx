import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ListPlus, Plus } from 'lucide-react'
import { Empty, SubjectTile } from '../components/ui'
import { SubjectGlyph } from '../components/Art'
import { useSubjectStats } from '../hooks/data'
import { useUI } from '../store/ui'

type Filter = 'All' | 'Due now' | 'Up to date'

export default function Library() {
  const stats = useSubjectStats()
  const open = useUI((s) => s.open)
  const [filter, setFilter] = useState<Filter>('All')
  const list = stats?.filter((s) => filter === 'All' || (filter === 'Due now' ? s.due + s.fresh > 0 : s.due + s.fresh === 0))
  const cardCount = stats?.reduce((a, s) => a + s.cards.length, 0) ?? 0
  return (
    <>
      <div className="pagehead">
        <div>
          <div className="eyebrow muted" style={{ marginBottom: 8 }}>Your learning space</div>
          <h1>My library</h1>
          <p>{stats ? `${stats.length} subjects · ${cardCount.toLocaleString('en')} cards` : 'A home for everything you want to remember.'}</p>
        </div>
        <div className="row wrap">
          <Link className="ghost" to="/add"><ListPlus size={18} />Add many cards</Link>
          <button className="btn" onClick={() => open('newDeck')}><Plus size={18} />New subject</button>
        </div>
      </div>
      <div className="row wrap" role="group" aria-label="Filter subjects" style={{ marginBottom: 18, gap: 8 }}>
        {(['All', 'Due now', 'Up to date'] as Filter[]).map((f) => (
          <button key={f} className="pill" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>
        ))}
      </div>
      {list && list.length === 0 && <Empty>{stats?.length ? 'Nothing here for this filter.' : 'No subjects yet. Create one to start growing.'}</Empty>}
      <div className="grid3">
        {list?.map((s) => <SubjectTile key={s.subject.id} subject={s.subject} due={s.due} fresh={s.fresh} progress={s.ev.progress} />)}
      </div>
      <section className="section">
        <div className="section-title"><h2>All subjects</h2><span className="muted small">{stats?.length ?? 0} subjects</span></div>
        <div className="card list">
          {stats?.map((s) => (
            <Link to={`/deck/${s.subject.id}`} className="listrow" key={s.subject.id} style={{ textDecoration: 'none' }}>
              <span className={`sub-icon ${s.subject.color}`}><SubjectGlyph icon={s.subject.icon} size={20} /></span>
              <span className="grow"><strong>{s.subject.name}</strong><small>{s.subject.description}</small></span>
              <span className="muted desktop-only">{s.cards.length} cards</span>
              <span className="muted desktop-only">{s.ev.stage}</span>
              <span className="chip">{s.due ? `${s.due} due` : s.fresh ? `${s.fresh} new` : 'Up to date'}</span>
              <ArrowRight size={18} aria-hidden />
            </Link>
          ))}
        </div>
      </section>
    </>
  )
}
