import { BookOpen, Code, Globe, Leaf, Map, Network, Sigma, type LucideProps } from 'lucide-react'
import type { SubjectIcon, SubjectColor } from '../db/types'
import type { Stage } from '../db/ops'

const ICONS = { network: Network, book: BookOpen, code: Code, globe: Globe, sigma: Sigma, map: Map, leaf: Leaf }
export function SubjectGlyph({ icon, ...p }: { icon: SubjectIcon } & LucideProps) {
  const C = ICONS[icon] ?? Leaf
  return <C strokeWidth={1.7} aria-hidden {...p} />
}

export const COLOR_HEX: Record<SubjectColor, [string, string]> = {
  lav: ['#9b82d2', '#bdade5'],
  mint: ['#36866e', '#6eae87'],
  peach: ['#e28a69', '#f5b697'],
  blue: ['#5d9bd0', '#9cc7ea'],
  yellow: ['#d9a92a', '#f4c95d'],
}
export const DOT: Record<SubjectColor, string> = { lav: 'var(--c-lav)', mint: 'var(--c-mint)', peach: 'var(--c-peach)', blue: 'var(--c-blue)', yellow: 'var(--c-yellow)' }

export function Logo({ size = 42 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <rect width="48" height="48" rx="15" fill="#286C57" />
      <path d="M24 37V19" stroke="#F9E6AC" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M24 29C9 29 9 14 11 13c13 0 15 9 13 16" fill="#A7DCC5" />
      <path d="M24 24C24 10 35 8 39 10c0 12-6 15-15 14" fill="#F4C95D" />
      <circle cx="10" cy="36" r="3" fill="#F18F72" />
    </svg>
  )
}

export function HeroArt() {
  return (
    <svg className="hero-art decor" viewBox="0 0 300 260" aria-hidden>
      <circle cx="175" cy="118" r="88" fill="#f7edc1" opacity=".8" />
      <circle cx="235" cy="52" r="24" fill="#f4c95d" />
      <circle cx="75" cy="72" r="10" fill="#f18f72" />
      <path d="M244 123l6 13 13 5-13 6-6 13-6-13-13-6 13-5z" fill="#fff7de" />
      <ellipse cx="173" cy="238" rx="95" ry="11" fill="#597b5530" />
      <path d="M155 214C105 177 88 122 109 96c46 4 65 67 46 118" fill="#f18f72" />
      <path d="M159 214c-16-75 9-122 65-153 23 68-11 126-65 153" fill="#36866e" />
      <path d="M163 214c34-58 81-66 105-40-18 37-54 50-105 40" fill="#a7dcc5" />
      <path d="M160 214c-4-51-5-89-6-112M160 214l52-80" stroke="#245f4c" strokeWidth="2" fill="none" strokeLinecap="round" />
      <g transform="rotate(-10 150 178)">
        <rect x="106" y="140" width="80" height="96" rx="13" fill="#9c8bd5" />
        <rect x="116" y="150" width="60" height="76" rx="8" fill="#e9def9" />
        <path d="M132 190l10 10 19-24" stroke="#635195" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <path d="M142 220h82l-12 31h-58Z" fill="#ffeed2" />
      <path d="M136 212h94v12h-94z" fill="#f0c882" />
      <circle cx="60" cy="194" r="9" fill="#f9d975" />
      <circle cx="267" cy="96" r="5" fill="#a992e3" />
    </svg>
  )
}

/** One plant drawn for a growth stage. Origin is the ground at (0,0). */
export function Plant({ stage, color, label, x, y, scale = 1, labelled = true }: { stage: Stage; color: SubjectColor; label?: string; x: number; y: number; scale?: number; labelled?: boolean }) {
  const [c, c2] = COLOR_HEX[color]
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cy="4" rx="36" ry="9" fill="#446348" opacity=".15" />
      {stage === 'Master' && (
        <>
          <path d="M-5 0V-64H5V0" fill="#977550" />
          <circle cy="-66" r="34" fill={c} />
          <circle cx="-26" cy="-49" r="23" fill={c2} />
          <circle cx="26" cy="-50" r="26" fill={c} />
          <circle cx="-6" cy="-83" r="24" fill={c2} />
          <circle cx="-18" cy="-61" r="4" fill="#ffe3a2" />
          <circle cx="15" cy="-81" r="4" fill="#ffe3a2" />
          <circle cx="29" cy="-44" r="4" fill="#ffe3a2" />
        </>
      )}
      {stage === 'Strengthen' && (
        <>
          <path d="M0 0V-62" stroke="#2f7a62" strokeWidth="5" strokeLinecap="round" />
          <path d="M0-28C0-48-14-58-38-56-36-34-22-26 0-28Z" fill={c} />
          <path d="M0-40C0-64 16-76 40-74 38-50 22-40 0-40Z" fill={c2} />
          <path d="M0-56C-6-70-2-86 10-94 18-78 12-64 0-56Z" fill={c} />
        </>
      )}
      {stage === 'Learn' && (
        <>
          <path d="M0 0V-26" stroke="#2f7a62" strokeWidth="4" strokeLinecap="round" />
          <path d="M0-18C0-30-8-36-22-35-21-22-12-17 0-18Z" fill={c} />
          <path d="M0-22C0-34 9-41 22-40 21-27 12-22 0-22Z" fill={c2} />
        </>
      )}
      {stage === 'Discover' && (
        <>
          <ellipse cy="-2" rx="16" ry="5" fill="#c7a77e" />
          <ellipse cx="0" cy="-9" rx="7" ry="10" fill="#a9784a" transform="rotate(25 0 -9)" />
        </>
      )}
      {labelled && label && (
        <>
          <rect x="-46" y="12" width="92" height="22" rx="8" fill="#fffdf5" />
          <text y="27" textAnchor="middle" fontSize="10.5" fill="#294438" fontWeight="700" fontFamily="Inter, sans-serif">{label.length > 15 ? label.slice(0, 14) + '…' : label}</text>
        </>
      )}
    </g>
  )
}

export interface GardenPlant { id: string; name: string; color: SubjectColor; stage: Stage }

const SPOTS: [number, number, number][] = [[100, 170, .95], [280, 150, 1.02], [460, 182, 1.04], [548, 226, .7], [190, 228, .75], [372, 236, .78], [40, 236, .6]]

export function GardenArt({ plants, dark = false, onPick, selected }: { plants: GardenPlant[]; dark?: boolean; onPick?: (id: string) => void; selected?: string }) {
  return (
    <svg className="garden-art" viewBox="0 0 600 270" role="img" aria-label={`Knowledge garden: ${plants.map((p) => `${p.name} is at ${p.stage}`).join(', ') || 'empty'}`}>
      <rect width="600" height="270" fill={dark ? '#263f39' : '#fbefd2'} />
      <circle cx="510" cy="50" r="32" fill="#f4c95d" />
      <path d="M65 45q20-21 39-2 18-21 36 2ZM345 35q17-17 33-1 15-18 32 1Z" fill="#fffdf3" opacity=".7" />
      <path d="M0 143Q112 90 256 146T600 125V270H0Z" fill={dark ? '#395d4b' : '#d7e8c5'} />
      <path d="M0 193Q135 142 267 188T600 170V270H0Z" fill={dark ? '#47745a' : '#b8d6a8'} />
      <path d="M230 270q100-48 59-66t45-53" stroke="#f7dfb0" strokeWidth="24" fill="none" strokeLinecap="round" />
      {[[30, 216], [195, 213], [378, 238], [505, 218], [180, 116], [340, 192]].map(([x, y]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
          <path d="M0 4v-12" stroke="#518c61" strokeWidth="2" />
          <circle cy="-9" r="5" fill="#f4c95d" />
          <circle cy="-9" r="2" fill="#f18f72" />
        </g>
      ))}
      {plants.slice(0, SPOTS.length).map((p, i) => {
        const [x, y, s] = SPOTS[i]
        return (
          <g key={p.id} onClick={onPick ? () => onPick(p.id) : undefined} style={{ cursor: onPick ? 'pointer' : undefined }} opacity={selected && selected !== p.id ? 0.75 : 1}>
            <Plant stage={p.stage} color={p.color} label={p.name} x={x} y={y} scale={s} />
          </g>
        )
      })}
    </svg>
  )
}

export function SproutFace({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <path d="M32 26C32 17 26 11 15 11 15 21 21 26 32 26Z" fill="#36866E" />
      <path d="M32 26C32 15 40 8 51 9 50 20 43 26 32 26Z" fill="#5FAF8E" />
      <ellipse cx="32" cy="42" rx="18" ry="16" fill="#A7DCC5" />
      <circle cx="26" cy="41" r="2.6" fill="#26382E" />
      <circle cx="38" cy="41" r="2.6" fill="#26382E" />
      <path d="M28 47q4 3 8 0" stroke="#26382E" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="21" cy="46" r="3" fill="#F18F72" opacity=".55" />
      <circle cx="43" cy="46" r="3" fill="#F18F72" opacity=".55" />
    </svg>
  )
}
