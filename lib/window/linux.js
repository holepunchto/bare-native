const EventEmitter = require('bare-events')
const { Config: LayoutConfig } = require('bare-yoga')
const GTKWindow = require('bare-gtk/window')
const alert = require('../alert')
const keyboard = require('../keyboard')
const appearance = require('../appearance')
const dimensions = require('../dimensions')
const application = require('#application')

module.exports = class NativeWindow extends EventEmitter {
  constructor(width, height) {
    super()

    this._native = new GTKWindow()
    this._native.defaultWidth = width
    this._native.defaultHeight = height

    application.window(this._native, this._unwatch.bind(this))
    application.release()

    this._content = null

    this._config = new LayoutConfig()

    this._onresize = this._resized.bind(this)

    // Layout is rounded to pixels, which change between displays.
    this._native.on('notify::scaleFactor', this.layout.bind(this))
  }

  get native() {
    return this._native
  }

  get title() {
    return this._native.title ?? ''
  }

  set title(title) {
    this._native.title = title
  }

  get contentView() {
    return this._content
  }

  show() {
    this._native.visible = true

    return this
  }

  hide() {
    this._native.visible = false

    return this
  }

  content(view) {
    this._unwatch()

    this._native.child = view._native
    this._content = view

    // GTK has no window resize notification, so the new size of the content area
    // arrives through the content's own layout pass.
    const manager = view._native.layoutManager

    if (manager !== null) manager.on('resize', this._onresize)

    this.layout()

    appearance._attach(this)
    dimensions._attach(this)
    alert._attach(this)
    keyboard._attach(this)

    return this
  }

  get keyboard() {
    return 0
  }

  get size() {
    if (this._content === null) return { width: 0, height: 0 }

    const native = this._content.native

    return { width: native.getWidth(), height: native.getHeight() }
  }

  get scale() {
    return this._native.scaleFactor
  }

  layout() {
    if (this._content === null) return

    if (this._content.destroyed) return

    const { width, height } = this.size

    // A window has no size until it has been mapped.
    if (width === 0 || height === 0) return

    this._config.pointScaleFactor = this.scale

    this._content.layout(width, height, this._config)
  }

  // Client side decorations sit outside the content area, so nothing covers it.

  _resized() {
    this.layout()

    this.emit('resize')
  }

  // A layout manager is kept while it is listened to, which would keep the
  // window too.
  _unwatch() {
    if (this._content === null) return

    const manager = this._content._native.layoutManager

    if (manager !== null) manager.off('resize', this._onresize)
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeWindow }
    }
  }
}
