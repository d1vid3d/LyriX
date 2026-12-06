module.exports = {
  packagerConfig: {
    asar: true,
    appBundleId: 'com.lyrix.app',
    executableName: 'LyriX',
    extraResource: ['src/renderer/assets/fonts/OFL.txt', 'src/renderer/assets/icons/LICENSE']
  },
  rebuildConfig: {},
  makers: [
    {
      name: '@electron-forge/maker-squirrel',
      config: {
        setupExe: 'LyriX Setup.exe',
        authors: 'LyriX'
      }
    }
  ]
}
