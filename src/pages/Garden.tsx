import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Sprout } from 'lucide-react'
import { GardenArt, Plant } from '../components/Art'
import { Progress } from '../components/ui'
import { useSubjectStats } from '../hooks/data'
import { resolvedDark, useSettings } from '../store/settings'
import type { Stage } from '../db/ops'

const NEXT: Record<Stage, string> = {
  Discover: 'Recall your first cards to sprout.',
  Learn: 'Keep a quarter of the cards for 21+ days with 75% recall.',
  Strengthen: 'Keep 70% of the cards for 21+ days with 85% recall.',
  Master: 'Fully grown. Keep reviewing and it stays in bloom. It never wilts.',
}

export default function Garden() {
  const stats = useSubjectStats()
  const theme = useSettings((s) => s.theme)
  const [sel, setSel] = useState<string | undefined>()
  const cur = stats?.find((s) => s.subject.id === sel) ?? stats?.[0]
  return (
    <>
      <div className="pagehead">
        <div><div className="eyebrow muted" style={{ marginBottom: 8 }}>Your learning space</div><h1>Knowledge garden</h1><p>Plants grow from what you truly remember, not from time spent. They never wilt.</p></div>
        <span className="chip"><Sprout size={16} />{stats?.length ?? 0} subjects</span>
      </div>
      <div className="grid2" style={{ gridTemplateColumns: 'minmax(0, 1.7fr) minmax(260px, 1fr)', alignItems: 'start' }}>
        <div className="card garden-preview">
          <GardenArt dark={resolvedDark(theme)} plants={(stats ?? []).map((s) => ({ id: s.subject.id, name: s.subject.name, color: s.subject.color, stage: s.ev.stage }))} onPick={setSel} selected={cur?.subject.id} />
          <div className="garden-text small muted">Click a plant, or choose a subject below.</div>
        </div>
        {cur && (
          <div className={`card flat ${cur.subject.color}`} style={{ border: 0 }}>
            <div className="eyebrow">{cur.ev.stage} stage</div>
            <h2 style={{ fontSize: 26, margin: '6px 0 12px' }}>{cur.subject.name}</h2>
            <div className="card flat stack" style={{ gap: 8, padding: 14 }}>
              <div className="row between"><span>Cards kept 21+ days</span><b>{cur.ev.mature} of {cur.ev.total}</b></div>
              <div className="row between"><span>Recall rate (30 days)</span><b>{cur.ev.recall30 === null ? 'not enough reviews yet' : `${Math.round(cur.ev.recall30 * 100)}%`}</b></div>
              <div className="row between"><span>Cards started</span><b>{cur.ev.reviewed}</b></div>
            </div>
            <p style={{ margin: '14px 0 6px', fontWeight: 600 }}>Next: {NEXT[cur.ev.stage]}</p>
            <Progress value={cur.ev.progress} label="Growth" />
            <div className="row wrap" style={{ marginTop: 16 }}>
              <Link className="btn" to={`/study?subject=${cur.subject.id}`}>Tend it now</Link>
              <Link className="ghost" to={`/deck/${cur.subject.id}`}>Open subject</Link>
            </div>
          </div>
        )}
      </div>
      <div className="grid4 section">
        {stats?.map((s) => (
          <button key={s.subject.id} className={`subject ${s.subject.color}`} aria-pressed={cur?.subject.id === s.subject.id} onClick={() => setSel(s.subject.id)} style={{ outline: cur?.subject.id === s.subject.id ? '3px solid var(--ink)' : undefined }}>
            <svg width="64" height="70" viewBox="-50 -100 100 110" aria-hidden><Plant stage={s.ev.stage} color={s.subject.color} x={0} y={0} labelled={false} scale={0.9} /></svg>
            <span className="name">{s.subject.name}</span><small>{s.ev.stage} · {s.ev.progress}%</small>
            <Progress value={s.ev.progress} label={`${s.subject.name} growth`} />
          </button>
        ))}
      </div>
      <section className="section card">
        <h2>How plants grow</h2>
        <div className="grid4 section" style={{ marginTop: 14 }}>
          {(['Discover', 'Learn', 'Strengthen', 'Master'] as Stage[]).map((st, i) => (
            <div key={st} className="row" style={{ alignItems: 'center' }}>
              <svg width="54" height="60" viewBox="-50 -100 100 110" aria-hidden><Plant stage={st} color="mint" x={0} y={0} labelled={false} scale={0.9} /></svg>
              <div><strong>{i + 1} · {st}</strong><div className="small muted">{['A seed: cards added', 'A sprout: first recalls', 'A plant: lasting memory', 'A tree: long-term mastery'][i]}</div></div>
            </div>
          ))}
        </div>
        <p className="small muted" style={{ marginTop: 14 }}>Growth uses FSRS evidence: how long each card stays in memory and how often you recall it. Missing days never shrink your garden.</p>
      </section>
    </>
  )
}
