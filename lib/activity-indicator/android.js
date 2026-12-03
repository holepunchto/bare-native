const NDKColorStateList = require('bare-ndk/color-state-list')
const NDKProgressBar = require('bare-ndk/progress-bar')
const NDKView = require('bare-ndk/view')

const NativeActivityIndicatorNode = require('../activity-indicator-node')
const Paint = require('../paint/android')
const style = require('../style')

// Android names its sizes through styles that cannot change after construction,
// so the sizes are set in pixels to match the Apple platforms.
const SIZES = { small: 16, large: 32 }

function argb(color) {
  const { red, green, blue, alpha } = style.color(color)

  return (
    ((Math.round(alpha * 255) << 24) |
      (Math.round(red * 255) << 16) |
      (Math.round(green * 255) << 8) |
      Math.round(blue * 255)) >>
    0
  )
}

module.exports = class NativeActivityIndicator extends NativeActivityIndicatorNode {
  constructor() {
    super()

    this._native = new NDKProgressBar()

    this._native.setIndeterminate(true)

    this._color = null

    this._painter = new Paint(this._native)
  }

  _natural() {
    const size = SIZES[this._size]

    return { width: size, height: size }
  }

  // A progress bar still draws when not animating, so it is hidden through its
  // visibility, which keeps its place in the layout.
  _animate(animating) {
    this._native.setVisibility(animating ? NDKView.VISIBLE : NDKView.INVISIBLE)
  }

  _paint(properties) {
    this._painter.apply(properties)

    if ('color' in properties) {
      const value = properties.color

      this._color = value === undefined ? null : argb(value)

      this._tint()
    }
  }

  _tint() {
    this._native.setIndeterminateTintList(
      this._color === null ? null : NDKColorStateList.valueOf(this._color)
    )
  }

  // A bar keeps the look of the theme it was made in, so it takes the look of
  // one made in the theme as it is now.
  _themed() {
    const fresh = new NDKProgressBar()
    const drawable = fresh.getIndeterminateDrawable()

    // A bar only sizes its drawable as its own size changes, so it takes the
    // bounds of the one it replaces.
    const { left, top, right, bottom } = this._native.getIndeterminateDrawable().getBounds()

    drawable.setBounds(left, top, right, bottom)

    this._native.setIndeterminateDrawable(drawable)

    // A tint of `null` would clear the one the drawable carries itself.
    const tint = fresh.getIndeterminateTintList()

    if (tint !== null) this._native.setIndeterminateTintList(tint)

    if (this._color !== null) this._tint()

    // A bar only starts the animation of its drawable as it is shown.
    if (this._native.getVisibility() === NDKView.VISIBLE) {
      this._native.setVisibility(NDKView.INVISIBLE).setVisibility(NDKView.VISIBLE)
    }
  }

  _destroy() {}

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeActivityIndicator }
    }
  }
}
