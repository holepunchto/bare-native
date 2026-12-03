const NDKActivity = require('bare-ndk/activity')
const NDKConfiguration = require('bare-ndk/configuration')

const { UI_MODE_NIGHT_MASK } = NDKConfiguration

// Without a theme of its own, an app is light whatever the night mode. Views
// take their colours from the theme as they are made, so it is applied before
// any view is.
NDKActivity.setTheme('Theme_DeviceDefault_DayNight')

paintWindow()

let changes = 0
let night = nightMode()

function nightMode() {
  return NDKActivity.getResources().getConfiguration().uiMode & UI_MODE_NIGHT_MASK
}

// Android only paints the background of a theme as it makes the window.
function paintWindow() {
  const value = NDKActivity.getTheme().resolveAttribute('windowBackground', true)

  if (value !== null && value.resourceId !== 0) {
    NDKActivity.getWindow().setBackgroundDrawableResource(value.resourceId)
  }
}

exports.color = function color(attribute) {
  return NDKActivity.getTheme().resolveAttribute(attribute, true).data
}

// Counts the night mode changes, so that colours read from the theme can tell
// when they are out of date.
exports.generation = function generation() {
  return changes
}

// Resolves the theme against a new night mode. Returns whether it changed, as
// views made before keep their colours and must be restyled.
exports.update = function update() {
  const current = nightMode()

  if (current === night) return false

  night = current
  changes++

  NDKActivity.getTheme().rebase()

  paintWindow()

  return true
}
