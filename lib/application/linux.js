const GTKApplication = require('bare-gtk/application')

// GTK quits an application as soon as nothing holds it, which on other
// platforms only Bare exiting does. It is held until a window holds it
// instead, after which closing the last window quits it, as on macOS.
const application = GTKApplication.getDefault().hold()

const windows = new Set()

let held = true
let onquit = null

exports.release = function release() {
  if (!held) return

  held = false

  application.release()
}

// GTK has no request to quit, only to close each window, and closing the last
// one is what quits.
exports.window = function window(native, onclose) {
  application.addWindow(native)

  windows.add(native)

  native.closeRequest = () => {
    if (onquit !== null && windows.size === 1) {
      onquit()

      return true
    }

    windows.delete(native)

    onclose()

    return false
  }
}

exports.intercept = function intercept(fn) {
  onquit = fn
}
