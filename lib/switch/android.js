const NDKSwitch = require('bare-ndk/switch')
const NDKView = require('bare-ndk/view')

const NativeSwitchNode = require('../switch-node')
const Paint = require('../paint/android')
const theme = require('../theme/android')
const { dp } = require('../metrics/android')

const { makeMeasureSpec, UNSPECIFIED } = NDKView.MeasureSpec

module.exports = class NativeSwitch extends NativeSwitchNode {
  constructor() {
    super()

    this._native = new NDKSwitch()

    this._painter = new Paint(this._native)

    this._native.on('checkedChanged', this._toggled.bind(this))
    this._native.on('focusChanged', (focused) => this._focused(focused))

    this._ring = true
  }

  _read() {
    return this._native.isChecked()
  }

  _write(value) {
    this._native.setChecked(value)
  }

  _natural() {
    const spec = makeMeasureSpec(0, UNSPECIFIED)

    this._native.measure(spec, spec)

    return {
      width: dp(this._native.getMeasuredWidth()),
      height: dp(this._native.getMeasuredHeight())
    }
  }

  // A switch draws its focus through the background, which this layer paints
  // over, so the stroke takes the theme accent while focused.
  _ringed(ring) {
    this._ring = ring

    if (ring === false) this._painter.focus(null)
  }

  _focused(focused) {
    if (focused && this._ring) {
      this._painter.focus({ width: 2, color: theme.color('colorAccent') })
    } else {
      this._painter.focus(null)
    }
  }

  _enabling(enabled) {
    this._native.setEnabled(enabled)
  }

  _paint(properties) {
    this._painter.apply(properties)
  }

  // A switch keeps the look of the theme it was made in, so it takes the look
  // of one made in the theme as it is now.
  _themed() {
    const fresh = new NDKSwitch()

    this._native.setThumbDrawable(fresh.getThumbDrawable())
    this._native.setTrackDrawable(fresh.getTrackDrawable())

    // A tint of `null` would clear the one the drawable carries itself.
    const thumbTint = fresh.getThumbTintList()
    const trackTint = fresh.getTrackTintList()

    if (thumbTint !== null) this._native.setThumbTintList(thumbTint)
    if (trackTint !== null) this._native.setTrackTintList(trackTint)

    // New drawables do not know whether the switch is checked until told.
    this._native.refreshDrawableState().jumpDrawablesToCurrentState()
  }

  _destroy() {}

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeSwitch }
    }
  }
}
