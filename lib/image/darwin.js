const AppKitColor = require('bare-app-kit/color')
const AppKitImage = require('bare-app-kit/image')
const AppKitImageView = require('bare-app-kit/image-view')

const NativeImageNode = require('../image-node')
const Paint = require('../paint/apple')
const style = require('../style')

const { ImageAlignment, ImageScaling } = require('bare-app-kit/graphics')

// `NSImageView` has no scaling that fills its box, so covering draws at the
// image's own size and `_fitted()` sets that size.
const SCALINGS = {
  cover: ImageScaling.ScaleNone,
  contain: ImageScaling.ScaleProportionallyUpOrDown,
  stretch: ImageScaling.ScaleAxesIndependently,
  center: ImageScaling.ScaleNone
}

module.exports = class NativeImage extends NativeImageNode {
  constructor() {
    super()

    this._native = new AppKitImageView()

    this._native.wantsLayer = true
    this._native.imageScaling = SCALINGS.cover
    this._native.imageAlignment = ImageAlignment.AlignCenter

    this._painter = new Paint(this._native)

    this._image = null
    this._tint = null

    this._painter.layer.masksToBounds = true
  }

  _decode(source) {
    const image = source === null ? null : AppKitImage.initWithContentsOfFile(source)

    if (image !== null) image.template = this._tint !== null

    this._image = image
    this._native.image = image

    return image === null ? null : image.size
  }

  // The view centres the image and the layer clips the overflow, so only the
  // size is needed.
  _fitted() {
    if (this._image === null) return

    const { width, height } = this._placement()

    this._image.size = { width, height }

    this._native.needsDisplay = true
  }

  _resized(width, height) {
    this._painter.resize(width, height)
  }

  _untransform() {
    this._painter.untransform()
  }

  // AppKit only tints template images, so the flag follows the tint.
  _tinted(tint) {
    this._tint = tint

    this._native.contentTintColor =
      tint === null
        ? null
        : AppKitColor.colorWithSRGBRed(tint.red, tint.green, tint.blue, tint.alpha)

    if (this._image !== null) this._image.template = tint !== null

    this._native.needsDisplay = true
  }

  _paint(properties) {
    this._painter.apply(properties)

    if ('tintColor' in properties) this._tinted(style.color(properties.tintColor))

    if (this._fit(properties)) {
      this._native.imageScaling = SCALINGS[this._mode]

      this._fitted()
    }
  }

  _destroy() {
    this._native.removeFromSuperview()
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeImage }
    }
  }
}
