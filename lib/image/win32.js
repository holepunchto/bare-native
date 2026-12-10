const WinUIBitmapImage = require('bare-win-ui/bitmap-image')
const WinUICanvas = require('bare-win-ui/canvas')
const WinUIImage = require('bare-win-ui/image')
const { Stretch } = require('bare-win-ui/enums')
const { pathToFileURL } = require('bare-url')

const NativeImageNode = require('../image-node')
const Paint = require('../paint/win32')

const STRETCHES = {
  cover: Stretch.UniformToFill,
  contain: Stretch.Uniform,
  stretch: Stretch.Fill,
  center: Stretch.None
}

// An `Image` has no background, border or corner radius, so it sits in a
// canvas that carries those.
module.exports = class NativeImage extends NativeImageNode {
  constructor() {
    super()

    this._native = new WinUICanvas()

    this._image = new WinUIImage()

    this._image.stretch = STRETCHES.cover

    this._native.children.insertAt(0, this._image)

    this._bitmap = null

    this._painter = new Paint(this._native, { clipped: true, panel: true })
  }

  // A `BitmapImage` decodes asynchronously and reports through its own events.
  // The element's events are not used as they also fire for replaced bitmaps.
  _decode(source) {
    this._forget()

    if (source === null) {
      this._image.source = null

      return null
    }

    const bitmap = new WinUIBitmapImage()

    bitmap.on('imageOpened', () => {
      this._forget()
      this._onopened(bitmap, source)
    })

    bitmap.on('imageFailed', () => {
      this._forget()
      this._decoded(null, source)
    })

    this._bitmap = bitmap

    this._image.source = bitmap

    // Setting the URI starts the decode, so the bitmap is attached first.
    bitmap.uriSource = pathToFileURL(source).href

    return undefined
  }

  // A bitmap that is listened to stays alive, so its listeners go once it has
  // reported or been replaced.
  _forget() {
    if (this._bitmap === null) return

    this._bitmap.removeAllListeners()
    this._bitmap = null
  }

  _onopened(bitmap, source) {
    this._decoded({ width: bitmap.pixelWidth, height: bitmap.pixelHeight }, source)
  }

  _resized(width, height) {
    super._resized(width, height)

    this._painter.resize(width, height)
  }

  // `None` draws at the element's top left rather than its centre, and an
  // element in a canvas cannot be aligned, so it is sized and placed explicitly.
  _fitted() {
    const { x, y, width, height } =
      this._mode === 'center' ? this._placement() : { x: 0, y: 0, ...this._box }

    WinUICanvas.setLeft(this._image, x)
    WinUICanvas.setTop(this._image, y)

    this._image.width = width
    this._image.height = height
  }

  _paint(properties) {
    this._painter.apply(properties)

    if (this._fit(properties)) {
      this._image.stretch = STRETCHES[this._mode]

      this._fitted()
    }
  }

  _destroy() {
    this._forget()
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeImage }
    }
  }
}
