const { UserInterfaceStyle } = require('bare-ui-kit/constants')

const STYLES = { light: UserInterfaceStyle.Light, dark: UserInterfaceStyle.Dark }

// The override is set on the window so that every view inherits it.
function root(window) {
  return window.native
}

exports.read = function read(window) {
  return root(window).traitCollection.userInterfaceStyle === UserInterfaceStyle.Dark
    ? 'dark'
    : 'light'
}

exports.write = function write(window, colorScheme) {
  root(window).overrideUserInterfaceStyle =
    colorScheme === null ? UserInterfaceStyle.Unspecified : STYLES[colorScheme]
}

exports.watch = function watch(window, onchange) {
  const view = window.contentView._native

  const registration = view.registerForTraitChangesWithHandler(['UITraitUserInterfaceStyle'], () =>
    onchange(exports.read(window))
  )

  return () => view.unregisterForTraitChanges(registration)
}
