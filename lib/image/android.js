const NDKBitmapFactory = require('bare-ndk/bitmap-factory')
const NDKColorStateList = require('bare-ndk/color-state-list')
const NDKDisplayMetrics = require('bare-ndk/display-metrics')
const NDKImageView = require('bare-ndk/image-view')

const NativeImageNode = require('../image-node')
const Paint = require('../paint/android')
const style = require('../style')

const { ScaleType } = NDKImageView

function argb(color) {
  const { red, green, blue, alpha } = color

  return (
    ((Math.round(alpha * 255) << 24) |
      (Math.round(red * 255) << 16) |
      (Math.round(green * 255) << 8) |
      Math.round(blue * 255)) >>
    0
  )
}

const SCALE_TYPES = {
  cover: ScaleType.CENTER_CROP,
  contain: ScaleType.FIT_CENTER,
  stretch: ScaleType.FIT_XY,
  center: ScaleType.CENTER
}

module.exports = class NativeImage extends NativeImageNode {
  constructor() {
    super()

    this._native = new NDKImageView()

    this._painter = new Paint(this._native)

    this._native.setScaleType(SCALE_TYPES.cover)
  }

  _decode(source) {
    const bitmap = source === null ? null : NDKBitmapFactory.decodeFile(source)

    if (bitmap === null) {
      this._native.setImageBitmap(null)

      return null
    }

    // Decoded bitmaps take the screen density, making a file's size differ per
    // device. Use a density of one, as `NSImage` and `UIImage` do. This must be set
    // before the bitmap is handed over, as the drawable reads its size then.
    bitmap.setDensity(NDKDisplayMetrics.DENSITY_DEFAULT)

    this._native.setImageBitmap(bitmap)

    return { width: bitmap.getWidth(), height: bitmap.getHeight() }
  }

  _paint(properties) {
    this._painter.apply(properties)

    if ('tintColor' in properties) {
      const tint = style.color(properties.tintColor)

      this._native.setImageTintList(tint === null ? null : NDKColorStateList.valueOf(argb(tint)))
    }

    if (this._fit(properties)) this._native.setScaleType(SCALE_TYPES[this._mode])
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeImage }
    }
  }
}
