const WinUIScrollViewer = require('bare-win-ui/scroll-viewer')
const {
  HorizontalAlignment,
  ScrollBarVisibility,
  ScrollMode,
  VerticalAlignment
} = require('bare-win-ui/enums')

const NativeScrollNode = require('../scroll-node')
const Paint = require('../paint/win32')
const forward = require('../events')

module.exports = class NativeScrollView extends NativeScrollNode {
  _create(horizontal) {
    const view = new WinUIScrollViewer()

    view.horizontalScrollMode = horizontal ? ScrollMode.Auto : ScrollMode.Disabled
    view.verticalScrollMode = horizontal ? ScrollMode.Disabled : ScrollMode.Auto

    view.horizontalScrollBarVisibility = horizontal
      ? ScrollBarVisibility.Auto
      : ScrollBarVisibility.Disabled

    view.verticalScrollBarVisibility = horizontal
      ? ScrollBarVisibility.Disabled
      : ScrollBarVisibility.Auto

    this._pending = false

    // The event only says whether the view is still moving, so the offset is read
    // back.
    this._forwarding = forward(this, view, { scroll: ['viewChanged', () => this.contentOffset] })

    // A scroll viewer is a control rather than a panel, so it casts no shadow.
    this._painter = new Paint(view)
    return view
  }

  // `ChangeView` scrolls on the next layout pass, so a read after a scroll forces
  // that pass. It is forced only then, because it also runs any other pending
  // layout.
  _scrolled() {
    if (this._pending) {
      this._pending = false

      this._native.updateLayout()
    }

    return { x: this._native.horizontalOffset, y: this._native.verticalOffset }
  }

  // A scroll is clamped to the size the content had on the last layout pass, so
  // a scroll past it first lays out the content at the size it was given.
  _scroll(x, y) {
    const view = this._native

    if (x > view.scrollableWidth || y > view.scrollableHeight) view.updateLayout()

    this._pending = view.changeView(x, y, null, true) || this._pending
  }

  // A XAML element given a size is otherwise centred in its container.
  _insert(child, index) {
    child._native.horizontalAlignment = HorizontalAlignment.Left
    child._native.verticalAlignment = VerticalAlignment.Top

    this._native.content = child._native
  }

  _remove(child) {
    this._native.content = null
  }

  // A canvas measures as nothing, so the scroll viewer needs an explicit size.
  _place(child, x, y, width, height) {
    child._native.width = width
    child._native.height = height
  }

  _resized(width, height) {
    this._painter.resize(width, height)
  }

  _paint(properties) {
    this._painter.apply(properties)
  }

  _destroy() {
    this._forwarding(false)
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeScrollView }
    }
  }
}
