import { useEffect, useState } from 'react'
import type { CharacterIdentity } from './CharacterGenerationScreen.tsx'

/**
 * The end of character creation, which is not the trait screen — it is here.
 *
 * Everything the player decided is spread across five screens and four routes: who they are and
 * what they are good at (`/api/game/:id`), what they filed and what it costs a week
 * (`/shopping`), when all of it actually happens (`/term`), and what it has already foreclosed
 * three years out (`/plan`). Each of those screens answers its own question well and none of them
 * can answer *"so what did I just build?"*, because the answer is one field from each.
 *
 * So this screen fetches all four and lays them side by side. It computes nothing: every number
 * below was totalled by the engine on the way out (ARCHITECTURE §4), which is the only reason a
 * summary can be trusted to agree with the screens it summarises. The one thing it does is
 * count list lengths — deadlines, squeezed days, tracks — and a length is not arithmetic about
 * the game, it is arithmetic about the payload.
 *
 * Deliberately absent, same as everywhere else: a grade, a letter, a prediction (§4.4). This is
 * the last screen before the term starts, which makes it the most tempting possible place to
 * promise an outcome, and the least honest.
 */

const BASE = (import.meta.env.VITE_HARVARD_SERVER as string | undefined) ?? 'http://127.0.0.1:4711'

// ── the character sheet (`/api/game/:id`) ─────────────────────────────────────────────

type CreationBlock = {
  hometown: string
  schoolType: string
  program: string
  targetTrack?: string
  budget: number
  traits: { id: string; cost: number; language?: string }[]
  languages: string[]
}

type Body = { energy: number; stress: number; condition: number }

type Sheet = {
  staleContent: boolean
  creation: CreationBlock
  traitNames: string[]
  /** `null` when the save no longer revalidates against content — the hash pin, surfaced. */
  levels: Record<string, number> | null
  actionCount: number
  state: { day: number; date: string; dateLong: string; body: Body }
}

// ── the card (`/api/game/:id/shopping`) ───────────────────────────────────────────────

type PricedCourse = {
  courseCode: string
  title: string
  effort: number
  open: boolean
  baseWeeklyHours: number
  personalWeeklyHours: number
  drivingTag?: string
}

type CartSummary = {
  effortTotal: number
  cap: number
  over: boolean
  overBy: number
  baseWeeklyHours: number
  personalWeeklyHours: number
  closed: string[]
}

type Enrolment = { term: string; courseCode: string; section?: string }

type ShoppingResponse = {
  term: string | null
  courses: PricedCourse[]
  enrolled: Enrolment[]
  summary: CartSummary
}

// ── the term (`/api/game/:id/term`) ───────────────────────────────────────────────────

type DueItem = { courseCode: string; title: string; kind: string; date: string }

type WeekLoad = { week: number; monday: string; sunday: string; due: DueItem[]; personalHours: number }

type TermResponse = {
  plan: {
    term: string
    firstDay: string
    lastDay: string
    days: { date: string; density: 'open' | 'workable' | 'squeezed' | 'gone' }[]
    weeks: WeekLoad[]
    collisions: { aTitle: string; bTitle: string; severity: 'hard' | 'soft'; dates: string[] }[]
    peakWeeks: number[]
  }
}

// ── the study plan (`/api/game/:id/plan`) ─────────────────────────────────────────────

type TrackStatus = 'done' | 'slack' | 'tight' | 'closed' | 'unplannable'

type TrackLine = {
  trackId: string
  name: string
  status: TrackStatus
  counted: string[]
  needMore: number
  slotsLeft: number
  reasons: string[]
}

type PlanResponse = { tracks: TrackLine[] }

/** §9.2's warnings, the same set shopping week's cart flags. Repeated here on purpose: this is
 * the screen after which the card stops being cheap to change. */
const AT_RISK: TrackStatus[] = ['closed', 'tight', 'unplannable']

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Display only, and the same three lines the calendar uses — `2026-09-01` as `1 Sep`. No date
 * library, and no second opinion about what a date means. */
const shortDate = (iso: string): string => {
  const [, m, d] = iso.split('-')
  return `${Number(d)} ${MONTHS[Number(m) - 1] ?? '?'}`
}

const hours = (n: number): string => `~${n}h/wk`

const sign = (n: number): string => (n > 0 ? `+${n}` : `${n}`)

type TermSummaryScreenProps = {
  identity: CharacterIdentity
  gameId: string | null
  /** Back to the calendar, which is where the gate that opened this screen lives. */
  onBack: () => void
  /** Back to shopping week — the loop, one last time. Nothing here is filed that a drop cannot
   * unfile, and a summary whose only exit is forward would be pretending otherwise. */
  onRevise?: (() => void) | undefined
}

export function TermSummaryScreen({ identity, gameId, onBack, onRevise }: TermSummaryScreenProps) {
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [cart, setCart] = useState<ShoppingResponse | null>(null)
  const [term, setTerm] = useState<TermResponse['plan'] | null>(null)
  const [tracks, setTracks] = useState<TrackLine[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  /**
   * Four fetches, one effect, and every one of them allowed to fail alone. A summary is the
   * wrong place to be all-or-nothing: if the planner is unreachable, the honest screen is one
   * that still tells you your Tuesday, not an error page about a route you were not asking
   * about. Only a missing character sheet is fatal, because without it there is no save.
   */
  useEffect(() => {
    if (gameId === null) return
    let stale = false
    const get = async <T,>(path: string): Promise<T | null> => {
      try {
        const res = await fetch(`${BASE}/api/game/${gameId}${path}`)
        return res.ok ? ((await res.json()) as T) : null
      } catch {
        return null
      }
    }

    void Promise.all([
      get<Sheet>(''),
      get<ShoppingResponse>('/shopping'),
      get<TermResponse>('/term'),
      get<PlanResponse>('/plan'),
    ]).then(([s, c, t, p]) => {
      if (stale) return
      if (s === null) {
        setError(`No save, or no server on ${BASE}. Start it with \`npm run server\` in another window.`)
        return
      }
      setSheet(s)
      setCart(c)
      setTerm(t ? t.plan : null)
      setTracks(p ? p.tracks : null)
    })

    return () => {
      stale = true
    }
  }, [gameId])

  const priced = new Map((cart?.courses ?? []).map((c) => [c.courseCode, c]))
  const enrolled = cart?.enrolled ?? []

  const deadlines = (term?.weeks ?? []).reduce((n, w) => n + w.due.length, 0)
  const peak = term?.weeks.find((w) => w.week === term.peakWeeks[0]) ?? null
  const tight = (term?.days ?? []).filter((d) => d.density === 'squeezed' || d.density === 'gone')
  const softClashes = (term?.collisions ?? []).filter((c) => c.severity === 'soft')

  const leading = (tracks ?? []).filter((t) => t.counted.length > 0)
  const atRisk = (tracks ?? []).filter((t) => AT_RISK.includes(t.status))

  return (
    <main className="summary-shell">
      <section className="summary-page" aria-labelledby="summary-title">
        <header className="character-header">
          <button className="back-button" type="button" onClick={onBack}>← Back</button>
          <span className="brand-name">HARVARD</span>
          <img className="character-crest" src="/harvard-logo.png" alt="Harvard University crest" />
        </header>

        <div className="summary-heading">
          <p className="kicker">{term ? term.term : 'Before the term'}</p>
          <h1 id="summary-title">This is the person you made, and the term you gave them.</h1>
          <p>
            Everything decided so far, on one screen, before any of it starts costing something.
            None of it is final — the card can still be changed, and this is the cheapest moment
            left to change it.
          </p>
        </div>

        {error !== null && <p className="course-refusal" role="alert">{error}</p>}

        {gameId === null && (
          <p className="calendar-empty">
            No save yet, so there is nothing to summarise. Character creation writes one.
          </p>
        )}

        {sheet?.staleContent && (
          <p className="summary-stale" role="status">
            This save was made against a different version of the content. Everything below is
            recomputed against today's, which is why it might not match what you remember.
          </p>
        )}

        {sheet !== null && (
          <div className="summary-grid">
            <article className="summary-panel" aria-labelledby="summary-who">
              <h2 id="summary-who">Who</h2>
              <dl className="summary-facts">
                <dt>Name</dt>
                <dd>{identity.name}</dd>
                <dt>Age</dt>
                <dd>{identity.age}</dd>
                <dt>From</dt>
                <dd>{sheet.creation.hometown}</dd>
                <dt>School</dt>
                <dd>{identity.school} · {sheet.creation.schoolType}</dd>
                <dt>Programme</dt>
                <dd>{sheet.creation.program}</dd>
                {sheet.creation.targetTrack && (
                  <>
                    <dt>Aiming at</dt>
                    <dd>{sheet.creation.targetTrack}</dd>
                  </>
                )}
                <dt>Languages</dt>
                <dd>{sheet.creation.languages.length > 0 ? sheet.creation.languages.join(', ') : 'English only'}</dd>
                <dt>Starting</dt>
                <dd>{sheet.state.dateLong}</dd>
              </dl>
              {/* Energy and stress are the day loop's currency, and this is where they start —
                  worth stating, because nothing on the earlier screens ever showed them. */}
              <p className="summary-body-line">
                Energy {sheet.state.body.energy} · stress {sheet.state.body.stress} · condition{' '}
                {sheet.state.body.condition}
              </p>
            </article>

            <article className="summary-panel" aria-labelledby="summary-traits">
              <h2 id="summary-traits">Traits</h2>
              {sheet.traitNames.length === 0 ? (
                <p className="summary-none">None taken. The whole budget went unspent.</p>
              ) : (
                <ul className="summary-traits">
                  {sheet.traitNames.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              )}
              <h3>Ability scores</h3>
              {sheet.levels === null ? (
                <p className="summary-none">
                  The build no longer validates against content, so levels could not be derived.
                </p>
              ) : (
                <ul className="ability-scores">
                  {Object.entries(sheet.levels).map(([tag, v]) => (
                    <li key={tag}>
                      <span>{tag}</span>
                      <span className={v > 0 ? 'positive' : v < 0 ? 'negative' : 'zero'}>
                        {v === 0 ? '—' : sign(v)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </article>

            <article className="summary-panel wide" aria-labelledby="summary-card">
              <h2 id="summary-card">The card</h2>
              {cart === null ? (
                <p className="summary-none">The card did not load.</p>
              ) : enrolled.length === 0 ? (
                <p className="summary-none">Nothing enrolled. A completely empty term is legal.</p>
              ) : (
                <>
                  <ul className="summary-card-rows">
                    {enrolled.map((e) => {
                      const p = priced.get(e.courseCode)
                      return (
                        <li key={e.courseCode}>
                          <span className="summary-course">
                            {p?.title ?? e.courseCode}
                            {e.section ? ` · section ${e.section}` : ''}
                          </span>
                          <span className="summary-price">
                            effort {p?.effort ?? '?'} · {p ? hours(p.personalWeeklyHours) : '—'}
                            {p && p.personalWeeklyHours !== p.baseWeeklyHours
                              ? ` (${hours(p.baseWeeklyHours)} prepared)`
                              : ''}
                            {p?.drivingTag ? ` · ${p.drivingTag} is what makes it expensive` : ''}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                  {/* §4.6 again: over the cap is a legal card that got filed, so the total says
                      so plainly instead of dressing it up as a failure. */}
                  <p className={cart.summary.over ? 'summary-total over' : 'summary-total'}>
                    {enrolled.length} courses · effort {cart.summary.effortTotal} / {cart.summary.cap} ·{' '}
                    {hours(cart.summary.personalWeeklyHours)}
                    {cart.summary.baseWeeklyHours !== cart.summary.personalWeeklyHours
                      ? ` (${hours(cart.summary.baseWeeklyHours)} for someone prepared)`
                      : ''}
                  </p>
                  {cart.summary.over && (
                    <p className="summary-warning">
                      {cart.summary.overBy} over the semester effort cap. Nobody stopped you, and
                      nobody is going to.
                    </p>
                  )}
                </>
              )}
            </article>

            <article className="summary-panel" aria-labelledby="summary-term">
              <h2 id="summary-term">The term</h2>
              {term === null ? (
                <p className="summary-none">The term calendar did not load.</p>
              ) : (
                <dl className="summary-facts">
                  <dt>Runs</dt>
                  <dd>{shortDate(term.firstDay)} to {shortDate(term.lastDay)} · {term.weeks.length} weeks</dd>
                  <dt>Deadlines</dt>
                  <dd>{deadlines} across the term</dd>
                  <dt>Worst week</dt>
                  <dd>
                    {peak
                      ? `Week ${peak.week} (${shortDate(peak.monday)}) · ${peak.due.length} due · ${peak.personalHours.toFixed(1)} h`
                      : 'no week stands out'}
                  </dd>
                  <dt>Squeezed days</dt>
                  <dd>{tight.length} of {term.days.length}</dd>
                  <dt>Overlaps left</dt>
                  <dd>
                    {softClashes.length === 0
                      ? 'none'
                      : `${softClashes.length}, each with a skippable side`}
                  </dd>
                </dl>
              )}
            </article>

            <article className="summary-panel" aria-labelledby="summary-plan">
              <h2 id="summary-plan">Where it leads</h2>
              {tracks === null ? (
                <p className="summary-none">The study plan did not load.</p>
              ) : leading.length === 0 ? (
                <p className="summary-none">
                  Nothing on the card counts toward a concentration. That is a legal first term and
                  a real cost — the slots are spent either way.
                </p>
              ) : (
                <ul className="summary-plan-lines">
                  {leading.map((t) => (
                    <li key={t.trackId} className={`plan-line ${t.status}`}>
                      <span className="plan-track">{t.name}</span>
                      <span className="plan-progress">
                        {t.counted.length} counted · {t.needMore} more of {t.slotsLeft} slots
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {atRisk.length > 0 && (
                <ul className="plan-warnings">
                  {atRisk.map((t) => (
                    <li key={t.trackId} className={t.status}>
                      <span aria-hidden="true">⚠ </span>
                      {t.name}: {t.reasons[0]}
                    </li>
                  ))}
                </ul>
              )}
            </article>
          </div>
        )}

        {sheet !== null && (
          <div className="summary-actions">
            {onRevise && (
              <button type="button" className="view-plan-button" onClick={onRevise}>
                ← Change the card
              </button>
            )}
            {/* There is no forward yet, and saying so is better than a button that lies. The day
                loop exists in the engine and has no browser screen (ARCHITECTURE §11.3), so this
                is honestly the end of the road rather than a step someone forgot to wire. */}
            <p className="summary-terminus">
              The term starts here. Living it day by day is the next thing to be built — the
              engine already knows how, and there is no screen for it yet.
            </p>
          </div>
        )}
      </section>
    </main>
  )
}
