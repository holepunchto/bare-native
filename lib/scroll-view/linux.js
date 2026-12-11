const GTKScrolledWindow = require('bare-gtk/scrolled-window')
const GTKViewport = require('bare-gtk/viewport')
const { PolicyType, ScrollablePolicy } = require('bare-gtk/constants')

const NativeScrollNode = require('../scroll-node')
const Paint = require('../paint/linux')
const forward = require('../events')

module.exports = class NativeScrollView extends NativeScrollNode {
  _create(horizontal) {
    const view = new GTKScrolledWindow()

    view.hscrollbarPolicy = horizontal ? PolicyType.AUTOMATIC : PolicyType.NEVER
    view.vscrollbarPolicy = horizontal ? PolicyType.NEVER : PolicyType.AUTOMATIC

    // A placed layout reports a minimum of zero, which the default scroll policy
    // would take as nothing to scroll, so the viewport is ours with a natural
    // policy.
    this._viewport = new GTKViewport(null, null)

    this._viewport.hscrollPolicy = ScrollablePolicy.NATURAL
    this._viewport.vscrollPolicy = ScrollablePolicy.NATURAL

    view.child = this._viewport

    // What scrolls is the adjustment, not the window.
    this._adjustment = horizontal ? view.hadjustment : view.vadjustment

    const adjustment = this._adjustment

    this._forwarding = forward(this, adjustment, {
      scroll: ['valueChanged', () => this.contentOffset]
    })

    this._onrelaid = this._relaid.bind(this)

    this._painter = new Paint(view)

    return view
  }

  _scrolled() {
    const value = this._adjustment.value

    return this._horizontal ? { x: value, y: 0 } : { x: 0, y: value }
  }

  _scroll(x, y) {
    this._adjustment.value = this._horizontal ? x : y
  }

  // The adjustment learns the size of the content when GTK allocates it, before
  // which a scroll is clamped to its previous size.
  _insert(child, index) {
    this._viewport.child = child._native

    child._manager.on('resize', this._onrelaid)
  }

  _remove(child) {
    child._manager.off('resize', this._onrelaid)

    this._viewport.child = null
  }

  // A scrolled window sizes its child from its measurement, which the layout
  // manager answers with the union of its children's frames.
  _place(child, x, y, width, height) {}

  _paint(properties) {
    this._painter.apply(properties)
  }

  _destroy() {
    this._forwarding(false)

    this._painter.destroy()
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeScrollView }
    }
  }
}
