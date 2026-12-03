const NDKEditText = require('bare-ndk/edit-text')
const NDKEditorInfo = require('bare-ndk/editor-info')
const NDKFrameGroup = require('bare-ndk/frame-group')
const NDKGravity = require('bare-ndk/gravity')
const NDKInputType = require('bare-ndk/input-type')
const NDKTextView = require('bare-ndk/text-view')
const NDKTypedValue = require('bare-ndk/typed-value')
const NDKTypeface = require('bare-ndk/typeface')
const NDKView = require('bare-ndk/view')
const NDKWindowInsets = require('bare-ndk/window-insets')
const { constants } = require('bare-yoga')

const NativeTextInputNode = require('../text-input-node')
const Paint = require('../paint/android')
const style = require('../style')
const theme = require('../theme/android')
const { px, dp } = require('../metrics/android')

const { COMPLEX_UNIT_PX } = NDKTypedValue
const { makeMeasureSpec, AT_MOST, UNSPECIFIED } = NDKView.MeasureSpec

const ALIGNMENT = {
  left: NDKGravity.LEFT,
  center: NDKGravity.CENTER_HORIZONTAL,
  right: NDKGravity.RIGHT,
  justify: NDKGravity.START,
  natural: NDKGravity.START
}

// Android packs all four hints into one set of flags, so they are written together.
const KEYBOARD = {
  default: NDKInputType.TYPE_CLASS_TEXT,
  'number-pad': NDKInputType.TYPE_CLASS_NUMBER,
  'decimal-pad': NDKInputType.TYPE_CLASS_NUMBER | NDKInputType.TYPE_NUMBER_FLAG_DECIMAL,
  numeric: NDKInputType.TYPE_CLASS_NUMBER | NDKInputType.TYPE_NUMBER_FLAG_DECIMAL,
  'email-address': NDKInputType.TYPE_CLASS_TEXT | NDKInputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS,
  'phone-pad': NDKInputType.TYPE_CLASS_PHONE,
  url: NDKInputType.TYPE_CLASS_TEXT | NDKInputType.TYPE_TEXT_VARIATION_URI
}

const CAPITALIZE = {
  none: 0,
  sentences: NDKInputType.TYPE_TEXT_FLAG_CAP_SENTENCES,
  words: NDKInputType.TYPE_TEXT_FLAG_CAP_WORDS,
  characters: NDKInputType.TYPE_TEXT_FLAG_CAP_CHARACTERS
}

const RETURN_KEY = {
  default: NDKEditorInfo.IME_ACTION_UNSPECIFIED,
  done: NDKEditorInfo.IME_ACTION_DONE,
  go: NDKEditorInfo.IME_ACTION_GO,
  next: NDKEditorInfo.IME_ACTION_NEXT,
  search: NDKEditorInfo.IME_ACTION_SEARCH,
  send: NDKEditorInfo.IME_ACTION_SEND
}

const CACHE_LIMIT = 4096

let defaults = null

function resolve() {
  if (defaults !== null && defaults.generation === theme.generation()) return

  const field = new NDKEditText()

  // Android reads the layout parameters a parent gives the view as its text
  // changes after a measurement.
  const measuring = new NDKTextView().setText('M')

  new NDKFrameGroup().addView(measuring)

  defaults = {
    generation: theme.generation(),
    size: field.getTextSize(),
    typeface: field.getTypeface(),
    color: field.getCurrentTextColor(),
    hintTextColor: field.getCurrentHintTextColor(),
    measuring
  }
}

const measurements = new Map()

// A single line is as tall as a line of its font, whatever it holds.
function measure(size, width) {
  const key = `${size}\u0000${width}`

  let measured = measurements.get(key)

  if (measured !== undefined) return measured

  const view = defaults.measuring.setTextSize(COMPLEX_UNIT_PX, size)

  const spec =
    width === Infinity ? makeMeasureSpec(0, UNSPECIFIED) : makeMeasureSpec(width, AT_MOST)

  view.measure(spec, makeMeasureSpec(0, UNSPECIFIED))

  measured = { width: view.getMeasuredWidth(), height: view.getMeasuredHeight() }

  if (measurements.size === CACHE_LIMIT) measurements.delete(measurements.keys().next().value)

  measurements.set(key, measured)

  return measured
}

module.exports = class NativeTextInput extends NativeTextInputNode {
  constructor(opts) {
    super(opts)

    this._native = new NDKEditText()

    // Replacing the background keeps the default drawable's padding, which
    // leaves no room for the text in a one line box. Yoga owns the padding.
    this._native.setPadding(0, 0, 0, 0)

    // Centre single line text and start multiline text at the top, as on the web.
    this._native.setGravity(this._vertical | NDKGravity.START)

    resolve()

    this._painter = new Paint(this._native)

    this._native.on('textChanged', this._ontextchanged.bind(this))
    this._native.on('selectionChanged', (start, end) => this._moved())
    this._native.on('focusChanged', (focused) => (focused ? this._focused() : this._blurred()))

    // The software keyboard's return key arrives as an editor action.
    if (this._multiline === false) {
      this._native.on('editorAction', () => this._submitted())
    }

    this._ringed(true)

    this._size = defaults.size

    this._hinted()

    if (this._multiline === false) this._layout.measure = this._onmeasure.bind(this)
  }

  _onmeasure(width, widthMode, height, heightMode) {
    const available = widthMode === constants.MEASURE_MODE.UNDEFINED ? Infinity : px(width)

    const measured = measure(this._size, available)

    return {
      width: available === Infinity ? dp(measured.width) : width,
      height: dp(measured.height)
    }
  }

  _read() {
    return this._native.getText().toString()
  }

  _write(value) {
    this._native.setText(value)
  }

  _placed() {
    this._native.setHint(this._placeholder)

    this._native.setHintTextColor(
      this._placeholderTextColor === null
        ? defaults.hintTextColor
        : argb(style.color(this._placeholderTextColor))
    )
  }

  // A field keeps the colours of the theme it was made in, so the ones it was
  // not given are set again.
  _themed() {
    resolve()

    if (this._own.color === undefined) this._native.setTextColor(defaults.color)

    this._placed()
  }

  _editing(editable) {
    this._native.setEnabled(editable)
  }

  _selected() {
    return { start: this._native.getSelectionStart(), end: this._native.getSelectionEnd() }
  }

  _select(start, end) {
    this._native.setSelection(start, end)
  }

  _ontextchanged(text, start, lengthBefore, lengthAfter) {
    this._typed(text.toString().slice(start, start + lengthAfter), start, start + lengthBefore)
    this._changed()
  }

  // Android draws focus through the background's focused state, which the
  // painter replaces, so the theme accent is drawn as a stroke while focused.
  _ringed(ring) {
    this._ring = ring

    if (ring === false) this._painter.focus(null)
  }

  _focused() {
    if (this._ring) this._painter.focus({ width: 2, color: theme.color('colorAccent') })

    super._focused()
  }

  _blurred() {
    this._painter.focus(null)

    super._blurred()
  }

  _hinted() {
    let type = KEYBOARD[this._keyboardType]

    // The class is the low four bits rather than a flag, so it must be masked.
    // The remaining flags only apply to text.
    if ((type & NDKInputType.TYPE_MASK_CLASS) === NDKInputType.TYPE_CLASS_TEXT) {
      type |= CAPITALIZE[this._autoCapitalize]

      if (this._multiline) type |= NDKInputType.TYPE_TEXT_FLAG_MULTI_LINE
      if (this._secureTextEntry) type |= NDKInputType.TYPE_TEXT_VARIATION_PASSWORD
    }

    if (this._autoCorrect === false) type |= NDKInputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS

    this._native.setInputType(type).setImeOptions(RETURN_KEY[this._returnKeyType])
  }

  // Android only shows the keyboard for a field focused while its window has
  // focus, which it lacks at startup.
  _focus() {
    this._native.requestFocus()

    const controller = this._native.getWindowInsetsController()

    if (controller !== null) controller.show(NDKWindowInsets.Type.ime())
  }

  _blur() {
    this._native.clearFocus()
  }

  _paint(properties) {
    this._painter.apply(properties)

    if (this._inherit(properties)) {
      this._size = this._own.fontSize === undefined ? defaults.size : px(this._own.fontSize)

      this._native.setTextSize(COMPLEX_UNIT_PX, this._size).setTypeface(typeface(this._own))

      // Setting a typeface drops the password transformation, so restore it.
      if (this._secureTextEntry) this._hinted()

      if (this._own.color !== undefined) {
        this._native.setTextColor(argb(style.color(this._own.color)))
      }

      this._remeasure()
    }

    if ('textAlign' in properties) {
      this._native.setGravity(this._vertical | ALIGNMENT[properties.textAlign])
    }
  }

  get _vertical() {
    return this._multiline ? NDKGravity.TOP : NDKGravity.CENTER_VERTICAL
  }

  // An `EditText` pads its own text.
  _resized(width, height) {
    const { top, right, bottom, left } = this._padding

    this._native.setPadding(px(left), px(top), px(right), px(bottom))
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeTextInput }
    }
  }
}

function typeface({ fontFamily, fontWeight, fontStyle }) {
  const family = fontFamily === undefined ? null : fontFamily
  const weight = style.weight(fontWeight) || 400
  const italic = style.italic(fontStyle)

  const base = family === null ? defaults.typeface : NDKTypeface.create(family, NDKTypeface.NORMAL)

  return NDKTypeface.create(base, weight, italic)
}

function argb({ red, green, blue, alpha }) {
  return (
    (Math.round(alpha * 255) << 24) |
    (Math.round(red * 255) << 16) |
    (Math.round(green * 255) << 8) |
    Math.round(blue * 255)
  )
}
