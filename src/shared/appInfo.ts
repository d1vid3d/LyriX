import type { LyrixDataStatus } from './types'

/**
 * Read-only runtime facts for the About dialog. Display-only values: no real file paths and no
 * persisted state cross this bridge.
 */
export interface AppInfo {
  packaged: boolean
  machineId: string
  lyrixData: {
    status: LyrixDataStatus
    formatVersion: number
  }
}
