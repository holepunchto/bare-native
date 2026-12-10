const UIKitActivityIndicatorView = require('bare-ui-kit/activity-indicator-view')
const UIKitColor = require('bare-ui-kit/color')

const NativeActivityIndicatorNode = require('../activity-indicator-node')
const Paint = require('../paint/apple')
const style = require('../style')

const SIZES = {
  small: UIKitActivityIndicatorView.Style.Medium,
  large: UIKitActivityIndicatorView.Style.Large
}

module.exports = class NativeActivityIndicator extends NativeActivityIndicatorNode {
  constructor() {
    super()

    this._native = new UIKitActivityIndicatorView()

    this._native.activityIndicatorViewStyle = SIZES.small

    this._painter = new Paint(this._native)

    this._native.startAnimating()
  }

  _natural() {
    return this._native.sizeThatFits(Infinity, Infinity)
  }

  _animate(animating) {
    if (animating) this._native.startAnimating()
    else this._native.stopAnimating()
  }

  _sized(size) {
    this._native.activityIndicatorViewStyle = SIZES[size]
  }

  // The border is a separate layer, so the painter needs the box size.
  _resized(width, height) {
    this._painter.resize(width, height)
  }

  _untransform() {
    this._painter.untransform()
  }

  _paint(properties) {
    this._painter.apply(properties)

    if ('color' in properties) {
      const value = properties.color

      this._native.color = value === undefined ? null : rgb(value)
    }
  }

  _destroy() {
    this._native.removeFromSuperview()
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeActivityIndicator }
    }
  }
}

function rgb(color) {
  const { red, green, blue, alpha } = style.color(color)

  return UIKitColor.colorWithRed(red, green, blue, alpha)
}
