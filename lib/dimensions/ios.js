const UIKitFont = require('bare-ui-kit/font')
const UIKitFontMetrics = require('bare-ui-kit/font-metrics')

// The unscaled body text size.
const BODY = 17

const metrics = UIKitFontMetrics.metricsForTextStyle(UIKitFont.TextStyle.Body)

exports.read = function read(window) {
  const screen = window.native.windowScene.screen

  const { width, height } = screen.bounds

  return {
    screen: { width, height },
    scale: window.scale,

    // UIKit exposes only a size category, so derive a factor by scaling a known size.
    fontScale: metrics.scaledValueForValue(BODY) / BODY
  }
}

exports.watch = function watch(window, onchange) {
  window.contentView._native.registerForTraitChangesWithHandler(
    ['UITraitPreferredContentSizeCategory'],
    () => onchange()
  )
}
