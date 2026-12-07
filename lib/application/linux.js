const GTKApplication = require('bare-gtk/application')

// GTK quits an application as soon as nothing holds it, which on other
// platforms only Bare exiting does. It is held until a window holds it
// instead, after which closing the last window quits it, as on macOS.
const application = GTKApplication.getDefault().hold()

let held = true

exports.release = function release() {
  if (!held) return

  held = false

  application.release()
}
