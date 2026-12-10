const AppKitView = require('bare-app-kit/view')

// A flipped view measures from the top left as Yoga does. AppKit only lets a
// view stop taking pointer events by answering no hit test, which also leaves
// out its subviews.
module.exports = class NativeAppKitView extends AppKitView {
  constructor() {
    super()

    this.targets = true
  }

  get flipped() {
    return true
  }

  hitTest(x, y) {
    return this.targets ? super.hitTest(x, y) : null
  }
}
