const EventEmitter = require('bare-events')
const { Config: LayoutConfig } = require('bare-yoga')
const WinUIWindow = require('bare-win-ui/window')
const alert = require('../alert')
const keyboard = require('../keyboard')
const appearance = require('../appearance')
const dimensions = require('../dimensions')
const application = require('#application')

const CONSUMED = ['pointerPressed', 'pointerReleased']

module.exports = class NativeWindow extends EventEmitter {
  constructor(width, height) {
    super()

    this._native = new WinUIWindow()

    application.window(this._native)

    // WinUI gives a new window a title of its own, where a window here has none
    // until it is given one.
    this._native.title = ''

    this._content = null

    this._config = new LayoutConfig()
    this._watched = null
    this._hidden = false

    this._onrootchanged = this.layout.bind(this)
    this._onloaded = () => this._resize(this._content)

    this._native.on('sizeChanged', this._onresize.bind(this))

    // The size of a window is in physical pixels, and its scale is only known
    // once it has content, so it is sized again then.
    this._requested = { width, height }

    this._native.appWindow.resizeClient(width, height)
  }

  get native() {
    return this._native
  }

  get title() {
    return this._native.title
  }

  set title(title) {
    this._native.title = title
  }

  get contentView() {
    return this._content
  }

  show() {
    // A window hidden through its app window is shown through it again.
    if (this._hidden) this._native.appWindow.show()

    this._hidden = false
    this._native.activate()

    return this
  }

  hide() {
    this._native.appWindow.hide()

    this._hidden = true

    return this
  }

  content(view) {
    if (this._content !== null) {
      for (const name of CONSUMED) this._content._native.off(name, consume)

      this._content._native.off('loaded', this._onloaded)
    }

    for (const name of CONSUMED) view._native.on(name, consume)

    this._native.content = view._native
    this._content = view

    this._resize(view)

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

    const { width, height } = this._native.bounds

    return { width, height }
  }

  // XAML only knows once the content is in its tree.
  get scale() {
    const root = this._root()

    return root === null ? 1 : root.rasterizationScale
  }

  // Layout is rounded to pixels, which change between displays, and only the
  // XAML root reports that.
  _root() {
    const root = this._content === null ? null : this._content.native.xamlRoot

    if (root !== null && root !== this._watched) {
      if (this._watched !== null) this._watched.off('changed', this._onrootchanged)

      this._watched = root

      root.on('changed', this._onrootchanged)
    }

    return root
  }

  layout() {
    if (this._content === null) return

    if (this._content.destroyed) return

    const { width, height } = this.size

    this._config.pointScaleFactor = this.scale

    this._content.layout(width, height, this._config)
  }

  _resize(view) {
    if (this._requested === null) return

    const root = view._native.xamlRoot

    if (root === null) {
      view._native.once('loaded', this._onloaded)

      return
    }

    const { width, height } = this._requested
    const scale = root.rasterizationScale

    this._requested = null

    this._native.appWindow.resizeClient(Math.round(width * scale), Math.round(height * scale))
  }

  _onresize() {
    this.layout()

    this.emit('resize')
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeWindow }
    }
  }
}

function consume(args) {
  args.handled = true
}
