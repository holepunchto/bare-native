const NDKActivity = require('bare-ndk/activity')
const NDKConfiguration = require('bare-ndk/configuration')
const NDKUiModeManager = require('bare-ndk/ui-mode-manager')

const { UI_MODE_NIGHT_MASK, UI_MODE_NIGHT_YES } = NDKConfiguration
const { MODE_NIGHT_AUTO, MODE_NIGHT_NO, MODE_NIGHT_YES } = NDKUiModeManager

const MODES = { light: MODE_NIGHT_NO, dark: MODE_NIGHT_YES }

// The manifest must list `uiMode` in the activity's `configChanges`, or a night mode change
// restarts the process instead of being reported. The activity reports it rather than a view,
// as a view attached after a change starts out with it and is never told.
exports.read = function read(window) {
  const { uiMode } = NDKActivity.getResources().getConfiguration()

  return (uiMode & UI_MODE_NIGHT_MASK) === UI_MODE_NIGHT_YES ? 'dark' : 'light'
}

exports.write = function write(window, colorScheme) {
  NDKUiModeManager.setApplicationNightMode(
    colorScheme === null ? MODE_NIGHT_AUTO : MODES[colorScheme]
  )
}

exports.watch = function watch(window, onchange) {
  const onconfigurationchanged = () => onchange(exports.read(window))

  NDKActivity.on('configurationChanged', onconfigurationchanged)

  return () => NDKActivity.off('configurationChanged', onconfigurationchanged)
}
