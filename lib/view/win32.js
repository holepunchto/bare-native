const WinUICanvas = require('bare-win-ui/canvas')
const WinUISolidColorBrush = require('bare-win-ui/solid-color-brush')

const NativeNode = require('../node')
const style = require('../style')
const Paint = require('../paint/win32')
const pointer = require('#pointer')

module.exports = class NativeView extends NativeNode {
  constructor() {
    super()

    this._native = new WinUICanvas()

    this._native.background = new WinUISolidColorBrush({ a: 0, r: 0, g: 0, b: 0 })

    this._painter = new Paint(this._native, { panel: true })

    pointer(this, this._native)
  }

  _insert(child, index) {
    this._native.children.insertAt(index, child._native)
  }

  _remove(child) {
    const children = this._native.children

    children.removeAt(children.indexOf(child._native).index)
  }

  _place(child, x, y, width, height) {
    WinUICanvas.setLeft(child._native, x)
    WinUICanvas.setTop(child._native, y)

    child._native.width = width
    child._native.height = height
  }

  // A clip and a border are composition objects in absolute pixels, so they need
  // the box size.
  _resized(width, height) {
    this._painter.resize(width, height)
  }

  _paint(properties) {
    if ('pointerEvents' in properties) {
      this._native.isHitTestVisible = style.targets(properties.pointerEvents)
    }

    this._painter.apply(properties)
  }

  _destroy() {
    this._native.removeAllListeners()
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeView }
    }
  }
}
