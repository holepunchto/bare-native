const NDKHorizontalScrollView = require('bare-ndk/horizontal-scroll-view')
const NDKScrollView = require('bare-ndk/scroll-view')

const NativeScrollNode = require('../scroll-node')
const Paint = require('../paint/android')
const forward = require('../events')
const { dp, px } = require('../metrics/android')

module.exports = class NativeScrollView extends NativeScrollNode {
  _create(horizontal) {
    const view = horizontal ? new NDKHorizontalScrollView() : new NDKScrollView()

    forward(this, view, { scroll: ['scrollChanged', () => this.contentOffset] })

    this._onrelaid = this._relaid.bind(this)

    // The parent may not clip, so the scroll view clips its own content.
    view.setClipToOutline(true)

    this._painter = new Paint(view)
    return view
  }

  _scrolled() {
    return { x: dp(this._native.getScrollX()), y: dp(this._native.getScrollY()) }
  }

  _scroll(x, y) {
    this._native.scrollTo(px(x), px(y))
  }

  // The content is resized on Android's own layout pass, before which a scroll
  // is clamped to its previous size.
  _insert(child, index) {
    this._native.addView(child._native, 0)

    child._native.on('sizeChanged', this._onrelaid)
  }

  _remove(child) {
    child._native.off('sizeChanged', this._onrelaid)

    this._native.removeView(child._native)
  }

  // Android lays out the child from its measurement, which for a `FrameGroup` is
  // the union of its children's frames.
  _place(child, x, y, width, height) {}

  _paint(properties) {
    this._painter.apply(properties)
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeScrollView }
    }
  }
}
