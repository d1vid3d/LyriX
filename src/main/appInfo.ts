import { app } from 'electron'
import type { AppInfo } from '../shared/appInfo'
import { LIBRARY_FILE_VERSION } from './lyrixdata/formats'
import type { LyrixDataStore } from './lyrixdata/lyrixDataStore'

/** Read-only runtime facts for the About dialog; safe to send over IPC. */
export function createAppInfo(lyrixData: LyrixDataStore): AppInfo {
  return {
    packaged: app.isPackaged,
    machineId: lyrixData.getMachineId(),
    lyrixData: {
      status: lyrixData.getStatus(),
      formatVersion: LIBRARY_FILE_VERSION
    }
  }
}
