import type { AppInfo } from '../../shared/appInfo'
import type { LyrixDataState } from '../../shared/types'

/** Tone of the static status dot shown beside the LyrixData state. */
export type AboutStatusTone = 'success' | 'warning' | 'error'

export interface AboutRow {
  label: string
  value: string
  /** When present, the dialog renders an icon-only Copy control for this value. */
  copyValue?: string
  /** When present, the dialog renders a static status dot before the value. */
  statusTone?: AboutStatusTone
}

export interface AboutSection {
  title: string
  rows: AboutRow[]
}

export interface AboutContent {
  sections: AboutSection[]
}

const LYRIXDATA_STATE_LABELS: Readonly<Record<LyrixDataState, string>> = {
  unbound: 'no folder open',
  'not-created': 'not created yet',
  ready: 'ready',
  'read-only': 'read-only',
  unavailable: 'unavailable',
  'newer-version': 'newer format'
}

const LYRIXDATA_STATE_TONES: Readonly<Record<LyrixDataState, AboutStatusTone>> = {
  unbound: 'warning',
  'not-created': 'warning',
  ready: 'success',
  'read-only': 'warning',
  unavailable: 'error',
  'newer-version': 'warning'
}

/**
 * Pure content for the permanent About page. Field content is always lowercase; the dialog renders
 * one left-aligned plaintext row per field and adds a static status dot where `statusTone` is set.
 */
export function buildAboutContent(appVersion: string, info: AppInfo): AboutContent {
  const { status, formatVersion } = info.lyrixData
  const installId = info.machineId.toLowerCase()
  const libraryId = status.libraryId?.toLowerCase() ?? null

  return {
    sections: [
      {
        title: 'Application',
        rows: [
          { label: 'Version', value: appVersion.toLowerCase() },
          {
            label: 'Build',
            value: info.packaged ? 'packaged build' : 'development build'
          }
        ]
      },
      {
        title: 'Install',
        rows: [{ label: 'Install ID', value: installId, copyValue: installId }]
      },
      {
        title: 'LyrixData',
        rows: [
          { label: 'Format', value: `v${formatVersion}`.toLowerCase() },
          {
            label: 'State',
            value: LYRIXDATA_STATE_LABELS[status.state],
            statusTone: LYRIXDATA_STATE_TONES[status.state]
          },
          libraryId
            ? { label: 'Library ID', value: libraryId, copyValue: libraryId }
            : { label: 'Library ID', value: '—' }
        ]
      }
    ]
  }
}
