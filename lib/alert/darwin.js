const AppKitAlert = require('bare-app-kit/alert')

const { ModalResponse } = require('bare-app-kit/application')

const { Style } = AppKitAlert

// AppKit has no per-button style, so a destructive button makes the alert critical.
function style(buttons) {
  return buttons.some((button) => button.style === 'destructive')
    ? Style.Critical
    : Style.Informational
}

exports.alert = function alert(window, title, message, buttons) {
  const native = new AppKitAlert()

  native.messageText = title

  if (message !== null) native.informativeText = message

  native.alertStyle = style(buttons)

  // AppKit lays out buttons right to left in the order they are added, so they
  // are added last first.
  for (let i = buttons.length - 1; i >= 0; i--) native.addButtonWithTitle(buttons[i].text)

  return native
    .beginSheetModalForWindow(window.native)
    .then((returnCode) => buttons.length - 1 - (returnCode - ModalResponse.AlertFirstButtonReturn))
}
