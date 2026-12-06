import packageJson from '../../../package.json'

/** Build-time application version used in menu and empty-state metadata strips. */
export const APP_VERSION = `v${packageJson.version}`
