import { describe, expect, it } from 'vitest'
import { buildAboutContent } from '../src/renderer/navigation/aboutModel'
import type { AboutContent, AboutRow, AboutRowTone } from '../src/renderer/navigation/aboutModel'
import type { AppInfo } from '../src/shared/appInfo'
import type { LyrixDataState, LyrixDataStatus } from '../src/shared/types'

const MACHINE_ID = '11111111-1111-4111-8111-111111111111'
const LIBRARY_ID = '22222222-2222-4222-8222-222222222222'

function makeInfo(options: { packaged?: boolean; status?: Partial<LyrixDataStatus> }): AppInfo {
  return {
    packaged: options.packaged ?? false,
    machineId: MACHINE_ID,
    lyrixData: {
      formatVersion: 1,
      status: {
        state: 'not-created',
        writable: true,
        libraryId: null,
        message: null,
        ...options.status
      }
    }
  }
}

function rowsById(content: AboutContent): Map<string, AboutRow> {
  return new Map(content.sections.flatMap((section) => section.rows.map((row) => [row.label, row])))
}

describe('about page content', () => {
  it('shows the version and development build label', () => {
    const rows = rowsById(buildAboutContent('v0.1.0', makeInfo({ packaged: false })))

    expect(rows.get('Version')).toMatchObject({ value: 'v0.1.0', tag: true })
    expect(rows.get('Build')).toMatchObject({
      value: 'Development build',
      tag: true,
      tone: 'muted'
    })
  })

  it('shows the packaged build label', () => {
    const rows = rowsById(buildAboutContent('v0.1.0', makeInfo({ packaged: true })))

    expect(rows.get('Build')).toMatchObject({
      value: 'Packaged build',
      tag: true,
      tone: 'default'
    })
  })

  it('offers the install id as a copyable value', () => {
    const rows = rowsById(buildAboutContent('v0.1.0', makeInfo({})))

    expect(rows.get('Install ID')).toEqual({
      label: 'Install ID',
      value: MACHINE_ID,
      copyValue: MACHINE_ID
    })
  })

  it('shows the LyrixData format and ready library id', () => {
    const rows = rowsById(
      buildAboutContent(
        'v0.1.0',
        makeInfo({ status: { state: 'ready', writable: true, libraryId: LIBRARY_ID } })
      )
    )

    expect(rows.get('Format')).toMatchObject({ value: 'v1', tag: true })
    expect(rows.get('State')).toMatchObject({ value: 'Ready', tag: true, tone: 'default' })
    expect(rows.get('Library ID')).toEqual({
      label: 'Library ID',
      value: LIBRARY_ID,
      copyValue: LIBRARY_ID
    })
  })

  it('shows a missing library id without a copy value', () => {
    const rows = rowsById(buildAboutContent('v0.1.0', makeInfo({})))

    expect(rows.get('State')).toMatchObject({
      value: 'Not created yet',
      tag: true,
      tone: 'muted'
    })
    expect(rows.get('Library ID')).toEqual({ label: 'Library ID', value: '—' })
  })

  it('labels and tones every LyrixData state', () => {
    const states: Record<LyrixDataState, { label: string; tone: AboutRowTone }> = {
      unbound: { label: 'No folder open', tone: 'muted' },
      'not-created': { label: 'Not created yet', tone: 'muted' },
      ready: { label: 'Ready', tone: 'default' },
      'read-only': { label: 'Read-only', tone: 'warning' },
      unavailable: { label: 'Unavailable', tone: 'error' },
      'newer-version': { label: 'Newer format', tone: 'warning' }
    }

    for (const [state, expected] of Object.entries(states) as [
      LyrixDataState,
      { label: string; tone: AboutRowTone }
    ][]) {
      const rows = rowsById(buildAboutContent('v0.1.0', makeInfo({ status: { state } })))
      expect(rows.get('State')).toMatchObject({
        value: expected.label,
        tag: true,
        tone: expected.tone
      })
    }
  })
})
