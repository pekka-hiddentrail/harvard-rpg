import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CharacterIdentity } from '../src/CharacterGenerationScreen.tsx'
import { TermSummaryScreen } from '../src/TermSummaryScreen.tsx'

const identity: CharacterIdentity = {
  name: 'Pekka',
  gender: 'woman',
  age: '18',
  country: 'United States',
  city: 'Boston',
  state: 'Massachusetts',
  school: 'Boston High School',
  avatarIndex: 0,
  seed: 'test-seed',
}

/**
 * Four routes, four fixtures. Every number in them is one the client could not derive — that is
 * the whole property this screen has to have, so the fixtures are built to catch a client that
 * started doing its own arithmetic: the effort total is not the sum of the rows, and the personal
 * hours are not the authored ones.
 */
const SHEET = {
  view: 'character',
  id: 'g1',
  contentHash: 'test-hash',
  staleContent: false,
  creation: {
    hometown: 'Boston, Massachusetts',
    schoolType: 'public',
    program: 'AB',
    budget: 6,
    traits: [{ id: 'night_owl', cost: 2 }],
    languages: ['Finnish'],
  },
  traitNames: ['Night owl', 'Quietly competitive'],
  levels: { math: 2, code: 0, writing: -1 },
  actionCount: 1,
  state: {
    day: 0,
    date: '2026-09-01',
    dateLong: 'Tuesday, 1 September 2026',
    body: { energy: 8, stress: 2, condition: 10, halvesSinceFood: 0, snackStreak: 0 },
    hoursBySubject: {},
    log: [],
  },
}

const CART = {
  contentHash: 'test-hash',
  term: 'fall2026',
  cap: 28,
  levels: SHEET.levels,
  courses: [
    {
      courseCode: 'cs50',
      title: 'CS50: Introduction to Computer Science',
      effort: 7,
      open: true,
      gaps: [],
      baseWeeklyHours: 9.8,
      personalWeeklyHours: 11.7,
      drivingTag: 'code',
    },
    {
      courseCode: 'expos20',
      title: 'Expository Writing 20',
      effort: 4,
      open: true,
      gaps: [],
      baseWeeklyHours: 6.5,
      personalWeeklyHours: 7.7,
      drivingTag: 'writing',
    },
  ],
  enrolled: [
    { term: 'fall2026', courseCode: 'cs50', section: '011' },
    { term: 'fall2026', courseCode: 'expos20' },
  ],
  summary: {
    effortTotal: 11,
    cap: 28,
    over: false,
    overBy: 0,
    baseWeeklyHours: 16.3,
    personalWeeklyHours: 19.4,
    closed: [],
  },
}

const TERM = {
  contentHash: 'test-hash',
  levels: SHEET.levels,
  plan: {
    term: 'fall2026',
    firstDay: '2026-09-01',
    lastDay: '2026-12-04',
    courses: [],
    days: [
      { date: '2026-10-12', density: 'open' },
      { date: '2026-10-13', density: 'squeezed' },
      { date: '2026-10-14', density: 'gone' },
      { date: '2026-10-15', density: 'workable' },
    ],
    weeks: [
      { week: 6, monday: '2026-10-05', sunday: '2026-10-11', due: [], personalHours: 0 },
      {
        week: 7,
        monday: '2026-10-12',
        sunday: '2026-10-18',
        due: [
          { courseCode: 'cs50', title: 'Problem Set 4', kind: 'pset', date: '2026-10-13' },
          { courseCode: 'expos20', title: 'Essay 2', kind: 'essay', date: '2026-10-16' },
        ],
        personalHours: 24.4,
      },
    ],
    collisions: [
      { aTitle: 'CS50 section 011', bTitle: 'Expos 20', severity: 'soft', dates: ['2026-10-13'] },
    ],
    peakWeeks: [7],
  },
}

const PLAN = {
  contentHash: 'test-hash',
  tracks: [
    {
      trackId: 'cs_basic',
      name: 'Computer Science',
      status: 'slack',
      counted: ['cs50'],
      needMore: 7,
      slotsLeft: 28,
      slack: 21,
      reasons: ['Needs 7 more of the 28 slots left; 21 spare.'],
    },
    {
      trackId: 'math_joint_primary',
      name: 'Mathematics, joint (primary field)',
      status: 'closed',
      counted: [],
      needMore: 30,
      slotsLeft: 28,
      slack: -2,
      reasons: ['Needs 30 more courses and 28 slots remain (7 terms × 4).'],
    },
  ],
}

function mockFetch(
  opts: { sheet?: object | null; cart?: object | null; term?: object | null; plan?: object | null } = {},
) {
  const answer = (fixture: object | null | undefined, fallback: object) =>
    fixture === null
      ? Promise.resolve(new Response(JSON.stringify({ error: 'no' }), { status: 404 }))
      : Promise.resolve(new Response(JSON.stringify(fixture ?? fallback)))

  return vi.fn((url: string) => {
    if (url.endsWith('/shopping')) return answer(opts.cart, CART)
    if (url.endsWith('/term')) return answer(opts.term, TERM)
    if (url.endsWith('/plan')) return answer(opts.plan, PLAN)
    if (/\/api\/game\/[^/]+$/.test(url)) return answer(opts.sheet, SHEET)
    throw new Error(`unexpected fetch: ${url}`)
  })
}

const panel = (name: string) => screen.getByRole('article', { name })

describe('the term summary', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const arrive = async () => {
    vi.stubGlobal('fetch', mockFetch())
    render(<TermSummaryScreen identity={identity} gameId="g1" onBack={() => {}} />)
    return screen.findByRole('article', { name: 'Who' })
  }

  it('puts the person, their traits and their levels on the same screen as the card', async () => {
    await arrive()

    const who = panel('Who')
    expect(within(who).getByText('Pekka')).toBeVisible()
    expect(within(who).getByText('Boston, Massachusetts')).toBeVisible()
    expect(within(who).getByText(/Boston High School · public/)).toBeVisible()
    expect(within(who).getByText('Finnish')).toBeVisible()
    expect(within(who).getByText('Tuesday, 1 September 2026')).toBeVisible()
    // The day loop's currency, which no earlier screen ever showed.
    expect(within(who).getByText(/Energy 8 · stress 2 · condition 10/)).toBeVisible()

    const traits = panel('Traits')
    expect(within(traits).getByText('Night owl')).toBeVisible()
    expect(within(traits).getByText('Quietly competitive')).toBeVisible()
    // Signed, and a zero rendered as a dash rather than as `+0` — same as the trait screen.
    expect(within(traits).getByText('+2')).toBeVisible()
    expect(within(traits).getByText('-1')).toBeVisible()
    expect(within(traits).getByText('—')).toBeVisible()
  })

  it('reports the card at the server’s totals, not at a sum of its own', async () => {
    await arrive()

    const card = panel('The card')
    expect(within(card).getByText(/CS50: Introduction to Computer Science · section 011/)).toBeVisible()
    expect(within(card).getByText(/effort 7 · ~11\.7h\/wk \(~9\.8h\/wk prepared\)/)).toBeVisible()
    expect(within(card).getByText(/code is what makes it expensive/)).toBeVisible()
    // 11, which is not 7 + 4 by coincidence but by the fixture — the point is the client took it.
    expect(within(card).getByText(/2 courses · effort 11 \/ 28 · ~19\.4h\/wk/)).toBeVisible()
  })

  it('says when the term is over the cap without pretending it was refused', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch({
        cart: { ...CART, summary: { ...CART.summary, effortTotal: 31, over: true, overBy: 3 } },
      }),
    )
    render(<TermSummaryScreen identity={identity} gameId="g1" onBack={() => {}} />)

    await screen.findByRole('article', { name: 'The card' })
    expect(screen.getByText(/3 over the semester effort cap/)).toBeVisible()
    expect(screen.getByText(/Nobody stopped you/)).toBeVisible()
  })

  it('counts the term: deadlines, the worst week, and the days that are gone', async () => {
    await arrive()

    const term = panel('The term')
    expect(within(term).getByText(/1 Sep to 4 Dec · 2 weeks/)).toBeVisible()
    expect(within(term).getByText('2 across the term')).toBeVisible()
    expect(within(term).getByText(/Week 7 \(12 Oct\) · 2 due · 24\.4 h/)).toBeVisible()
    // Squeezed and gone, out of every day in the plan.
    expect(within(term).getByText('2 of 4')).toBeVisible()
    expect(within(term).getByText(/1, each with a skippable side/)).toBeVisible()
  })

  it('carries the planner’s warnings forward — this is the last cheap moment to hear them', async () => {
    await arrive()

    const plan = panel('Where it leads')
    expect(within(plan).getByText('Computer Science')).toBeVisible()
    expect(within(plan).getByText(/1 counted · 7 more of 28 slots/)).toBeVisible()
    // A closed track counts toward nothing on the card, so it is only ever a warning.
    expect(within(plan).getByText(/Mathematics, joint \(primary field\)/)).toBeVisible()
    expect(within(plan).getByText(/28 slots remain/)).toBeVisible()
  })

  it('never predicts a grade, on the screen where it would be most tempting', async () => {
    vi.stubGlobal('fetch', mockFetch())
    const { container } = render(<TermSummaryScreen identity={identity} gameId="g1" onBack={() => {}} />)

    // §4.4 holds all the way to the last screen before the term. Every panel is on screen by
    // now, so this is the whole summary being asserted about, not a half-loaded one.
    await screen.findByRole('article', { name: 'Where it leads' })
    expect(container.textContent).not.toMatch(/\bgrade\b|\bGPA\b|\byou would get\b/i)
  })

  it('renders what did arrive when a route did not', async () => {
    vi.stubGlobal('fetch', mockFetch({ term: null, plan: null }))
    render(<TermSummaryScreen identity={identity} gameId="g1" onBack={() => {}} />)

    // The card is still worth reading with no calendar and no planner behind it. A summary that
    // is all-or-nothing is the wrong shape for a screen made of four independent answers.
    await screen.findByRole('article', { name: 'The card' })
    expect(within(panel('The term')).getByText(/did not load/)).toBeVisible()
    expect(within(panel('Where it leads')).getByText(/did not load/)).toBeVisible()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('is an error only when there is no save behind it', async () => {
    vi.stubGlobal('fetch', mockFetch({ sheet: null }))
    render(<TermSummaryScreen identity={identity} gameId="g1" onBack={() => {}} />)

    expect(await screen.findByRole('alert')).toHaveTextContent(/No save, or no server/)
    expect(screen.queryByRole('article', { name: 'Who' })).toBeNull()
  })

  it('says there is nothing to summarise rather than inventing a term, with no save', async () => {
    vi.stubGlobal('fetch', mockFetch())
    render(<TermSummaryScreen identity={identity} gameId={null} onBack={() => {}} />)

    expect(await screen.findByText(/nothing to summarise/)).toBeVisible()
  })

  it('warns when the save was made against different content', async () => {
    vi.stubGlobal('fetch', mockFetch({ sheet: { ...SHEET, staleContent: true } }))
    render(<TermSummaryScreen identity={identity} gameId="g1" onBack={() => {}} />)

    expect(await screen.findByText(/made against a different version of the content/)).toBeVisible()
  })

  it('offers both exits: back to the gate, and back to the card', async () => {
    const onBack = vi.fn()
    const onRevise = vi.fn()
    vi.stubGlobal('fetch', mockFetch())
    render(
      <TermSummaryScreen identity={identity} gameId="g1" onBack={onBack} onRevise={onRevise} />,
    )

    await screen.findByRole('article', { name: 'Who' })
    await userEvent.click(screen.getByRole('button', { name: /Change the card/ }))
    expect(onRevise).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: /Back/ }))
    expect(onBack).toHaveBeenCalledOnce()
  })
})
