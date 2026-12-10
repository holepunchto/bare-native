const { ElementTheme } = require('bare-win-ui/enums')

const THEMES = { light: ElementTheme.Light, dark: ElementTheme.Dark }

// XAML themes live on elements and are inherited, so the window's content is the root.
function root(window) {
  return window.contentView._native
}

exports.read = function read(window) {
  return root(window).actualTheme === ElementTheme.Dark ? 'dark' : 'light'
}

exports.write = function write(window, colorScheme) {
  root(window).requestedTheme = colorScheme === null ? ElementTheme.Default : THEMES[colorScheme]
}

exports.watch = function watch(window, onchange) {
  const element = root(window)
  const onthemechanged = () => onchange(exports.read(window))

  element.on('actualThemeChanged', onthemechanged)

  return () => element.off('actualThemeChanged', onthemechanged)
}
