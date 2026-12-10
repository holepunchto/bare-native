const AppKit = require('bare-app-kit/runtime')
const UIKit = require('bare-ui-kit/runtime')
const GTK = require('bare-gtk/runtime')
const NDK = require('bare-ndk/runtime')
const WinUI = require('bare-win-ui/runtime')

exports.prebuilds = {
  ...AppKit.prebuilds,
  ...UIKit.prebuilds,
  ...GTK.prebuilds,
  ...NDK.prebuilds,
  ...WinUI.prebuilds
}

exports.harness = {
  ...AppKit.harness,
  ...UIKit.harness,
  ...GTK.harness,
  ...NDK.harness,
  ...WinUI.harness
}
