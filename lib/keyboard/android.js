const NDKWindowInsets = require('bare-ndk/window-insets')

const { Type } = NDKWindowInsets

exports.show = function show(window) {
  const controller = window.contentView._native.getWindowInsetsController()

  if (controller !== null) controller.show(Type.ime())
}

// The keyboard is an inset here, so it is hidden directly rather than by ending the edit.
exports.dismiss = function dismiss(window) {
  const controller = window.contentView._native.getWindowInsetsController()

  if (controller !== null) controller.hide(Type.ime())
}
