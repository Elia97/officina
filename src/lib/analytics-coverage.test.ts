import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { useFixtureProject } from '../test-fixture.ts'
import { coverageOf, extractLinkEvents } from './analytics-coverage.ts'
import { extractTriggers } from './gtm-container.ts'

const trigger = (eventName: string) => ({
  eventName,
  firesOn: [],
  selectors: [],
  urlContains: [],
  unsupported: [],
})

useFixtureProject()

describe('extractLinkEvents', () => {
  it('reads the schemes and events out of the real link-tracking source', () => {
    const events = extractLinkEvents(readFileSync('src/lib/analytics/link-tracking.ts', 'utf8'))

    expect(events).toEqual([
      { prefix: 'tel:', event: 'click_to_call' },
      { prefix: 'mailto:', event: 'click_to_email' },
    ])
  })

  it('finds nothing in a source that pushes no link event', () => {
    expect(extractLinkEvents('export const x = 1')).toEqual([])
  })
})

describe('coverageOf', () => {
  it('marks an event covered only when a trigger fires on it', () => {
    const events = [
      { prefix: 'tel:', event: 'click_to_call' },
      { prefix: 'mailto:', event: 'click_to_email' },
    ]

    expect(coverageOf(events, [trigger('click_to_call')])).toEqual([
      { event: 'click_to_call', prefix: 'tel:', covered: true },
      { event: 'click_to_email', prefix: 'mailto:', covered: false },
    ])
  })

  it('covers nothing when the container has no trigger at all', () => {
    expect(coverageOf([{ prefix: 'tel:', event: 'click_to_call' }], [])).toEqual([
      { event: 'click_to_call', prefix: 'tel:', covered: false },
    ])
  })

  it('covers every Custom Event trigger of a single tag whose Event Name is {{Event}}', () => {
    const triggers = extractTriggers({
      macros: [{ function: '__e' }],
      tags: [{ function: '__gaawe', vtp_eventName: ['macro', 0] }],
      predicates: ['click_to_call', 'click_to_email'].map((arg1) => ({ function: '_eq', arg0: ['macro', 0], arg1 })),
      rules: [0, 1].map((predicate) => [
        ['if', predicate],
        ['add', 0],
      ]),
    })
    const events = ['click_to_call', 'click_to_email', 'click_to_chat'].map((event) => ({ prefix: '', event }))

    expect(coverageOf(events, triggers).map(({ covered }) => covered)).toEqual([true, true, false])
  })
})
