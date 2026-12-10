const GTKSettings = require('bare-gtk/settings')

// GTK cannot report the desktop's preferred scheme, so clearing the scheme restores the
// theme's initial setting rather than following the system.
let initial = null

function settings() {
  const defaults = GTKSettings.getDefault()

  if (initial === null) initial = defaults.applicationPreferDarkTheme

  return defaults
}

exports.read = function read(window) {
  return settings().applicationPreferDarkTheme ? 'dark' : 'light'
}

exports.write = function write(window, colorScheme) {
  const defaults = settings()

  defaults.applicationPreferDarkTheme = colorScheme === null ? initial : colorScheme === 'dark'
}

exports.watch = function watch(window, onchange) {
  const defaults = settings()
  const onnotify = () => onchange(exports.read(window))

  defaults.on('notify::applicationPreferDarkTheme', onnotify)

  return () => defaults.off('notify::applicationPreferDarkTheme', onnotify)
}
