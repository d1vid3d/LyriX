import type { AppInfo } from '../../shared/appInfo'
import type { LyrixDataState } from '../../shared/types'

export type AboutRowTone = 'default' | 'muted' | 'warning' | 'error'

export interface AboutRow {
  label: string
  value: string
  /** When present, the dialog renders a Copy control for this value. */
  copyValue?: string
  /** Render a compact chip instead of long-form mono text. */
  tag?: boolean
  tone?: AboutRowTone
}

export interface AboutSection {
  title: string
  rows: AboutRow[]
}

export interface AboutContent {
  sections: AboutSection[]
}

const LYRIXDATA_STATE_LABELS: Readonly<Record<LyrixDataState, string>> = {
  unbound: 'No folder open',
  'not-created': 'Not created yet',
  ready: 'Ready',
  'read-only': 'Read-only',
  unavailable: 'Unavailable',
  'newer-version': 'Newer format'
}

const LYRIXDATA_STATE_TONES: Readonly<Record<LyrixDataState, AboutRowTone>> = {
  unbound: 'muted',
  'not-created': 'muted',
  ready: 'default',
  'read-only': 'warning',
  unavailable: 'error',
  'newer-version': 'warning'
}

/**
 * Pure content for the permanent About page. Adding a field means adding one row here; the dialog
 * renders rows generically and uses the same two-column convention as the shortcut overlay.
 */
export function buildAboutContent(appVersion: string, info: AppInfo): AboutContent {
  const { status, formatVersion } = info.lyrixData

  return {
    sections: [
      {
        title: 'Application',
        rows: [
          { label: 'Version', value: appVersion, tag: true },
          {
            label: 'Build',
            value: info.packaged ? 'Packaged build' : 'Development build',
            tag: true,
            tone: info.packaged ? 'default' : 'muted'
          }
        ]
      },
      {
        title: 'Install',
        rows: [{ label: 'Install ID', value: info.machineId, copyValue: info.machineId }]
      },
      {
        title: 'LyrixData',
        rows: [
          { label: 'Format', value: `v${formatVersion}`, tag: true },
          {
            label: 'State',
            value: LYRIXDATA_STATE_LABELS[status.state],
            tag: true,
            tone: LYRIXDATA_STATE_TONES[status.state]
          },
          status.libraryId
            ? { label: 'Library ID', value: status.libraryId, copyValue: status.libraryId }
            : { label: 'Library ID', value: '—' }
        ]
      }
    ]
  }
}
