import { describe, expect, it } from 'vitest'
import { buildAboutContent } from '../src/renderer/navigation/aboutModel'
import type { AboutContent, AboutRow, AboutStatusTone } from '../src/renderer/navigation/aboutModel'
import type { AppInfo } from '../src/shared/appInfo'
import type { LyrixDataState, LyrixDataStatus } from '../src/shared/types'

const MACHINE_ID = 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA'
const LIBRARY_ID = 'BBBBBBBB-BBBB-4BBB-8BBB-BBBBBBBBBBBB'
const MACHINE_ID_LOWER = MACHINE_ID.toLowerCase()
const LIBRARY_ID_LOWER = LIBRARY_ID.toLowerCase()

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
  it('shows the lowercase version and development build label', () => {
    const rows = rowsById(buildAboutContent('V0.1.0', makeInfo({ packaged: false })))

    expect(rows.get('Version')).toEqual({ label: 'Version', value: 'v0.1.0' })
    expect(rows.get('Build')).toEqual({ label: 'Build', value: 'development build' })
  })

  it('shows the packaged build label', () => {
    const rows = rowsById(buildAboutContent('v0.1.0', makeInfo({ packaged: true })))

    expect(rows.get('Build')).toEqual({ label: 'Build', value: 'packaged build' })
  })

  it('offers the install id as a lowercase copyable value', () => {
    const rows = rowsById(buildAboutContent('v0.1.0', makeInfo({})))

    expect(rows.get('Install ID')).toEqual({
      label: 'Install ID',
      value: MACHINE_ID_LOWER,
      copyValue: MACHINE_ID_LOWER
    })
  })

  it('shows the LyrixData format, ready state, and library id', () => {
    const rows = rowsById(
      buildAboutContent(
        'v0.1.0',
        makeInfo({ status: { state: 'ready', writable: true, libraryId: LIBRARY_ID } })
      )
    )

    expect(rows.get('Format')).toEqual({ label: 'Format', value: 'v1' })
    expect(rows.get('State')).toEqual({
      label: 'State',
      value: 'ready',
      statusTone: 'success'
    })
    expect(rows.get('Library ID')).toEqual({
      label: 'Library ID',
      value: LIBRARY_ID_LOWER,
      copyValue: LIBRARY_ID_LOWER
    })
  })

  it('shows a missing library id without a copy value', () => {
    const rows = rowsById(buildAboutContent('v0.1.0', makeInfo({})))

    expect(rows.get('State')).toEqual({
      label: 'State',
      value: 'not created yet',
      statusTone: 'warning'
    })
    expect(rows.get('Library ID')).toEqual({ label: 'Library ID', value: '—' })
  })

  it('labels and tones every LyrixData state', () => {
    const states: Record<LyrixDataState, { label: string; tone: AboutStatusTone }> = {
      unbound: { label: 'no folder open', tone: 'warning' },
      'not-created': { label: 'not created yet', tone: 'warning' },
      ready: { label: 'ready', tone: 'success' },
      'read-only': { label: 'read-only', tone: 'warning' },
      unavailable: { label: 'unavailable', tone: 'error' },
      'newer-version': { label: 'newer format', tone: 'warning' }
    }

    for (const [state, expected] of Object.entries(states) as [
      LyrixDataState,
      { label: string; tone: AboutStatusTone }
    ][]) {
      const rows = rowsById(buildAboutContent('v0.1.0', makeInfo({ status: { state } })))
      expect(rows.get('State')).toEqual({
        label: 'State',
        value: expected.label,
        statusTone: expected.tone
      })
    }
  })

  it('keeps every field value lowercase', () => {
    const content = buildAboutContent(
      'V0.1.0',
      makeInfo({ packaged: true, status: { state: 'ready', libraryId: LIBRARY_ID } })
    )

    for (const row of content.sections.flatMap((section) => section.rows)) {
      expect(row.value).toBe(row.value.toLowerCase())
      if (row.copyValue) {
        expect(row.copyValue).toBe(row.value)
        expect(row.copyValue).toBe(row.copyValue.toLowerCase())
      }
    }
  })
})
