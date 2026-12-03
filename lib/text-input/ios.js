const UIKitAttributedString = require('bare-ui-kit/attributed-string')
const UIKitColor = require('bare-ui-kit/color')
const UIKitFont = require('bare-ui-kit/font')
const UIKitFontDescriptor = require('bare-ui-kit/font-descriptor')
const UIKitLabel = require('bare-ui-kit/label')
const UIKitParagraphStyle = require('bare-ui-kit/paragraph-style')
const UIKitTextField = require('bare-ui-kit/text-field')
const UIKitTextView = require('bare-ui-kit/text-view')
const UIKitView = require('bare-ui-kit/view')
const { constants } = require('bare-yoga')

const NativeTextInputNode = require('../text-input-node')
const Paint = require('../paint/apple')
const style = require('../style')

const ALIGNMENT = {
  left: UIKitLabel.TEXT_ALIGNMENT.LEFT,
  center: UIKitLabel.TEXT_ALIGNMENT.CENTER,
  right: UIKitLabel.TEXT_ALIGNMENT.RIGHT,
  justify: UIKitLabel.TEXT_ALIGNMENT.JUSTIFIED,
  natural: UIKitLabel.TEXT_ALIGNMENT.NATURAL
}

const WEIGHTS = [
  UIKitFont.WEIGHT.ULTRA_LIGHT,
  UIKitFont.WEIGHT.THIN,
  UIKitFont.WEIGHT.LIGHT,
  UIKitFont.WEIGHT.REGULAR,
  UIKitFont.WEIGHT.MEDIUM,
  UIKitFont.WEIGHT.SEMIBOLD,
  UIKitFont.WEIGHT.BOLD,
  UIKitFont.WEIGHT.HEAVY,
  UIKitFont.WEIGHT.BLACK
]

const DEFAULT_FONT_SIZE = 17

const KEYBOARD = {
  default: UIKitTextField.KEYBOARD_TYPE.DEFAULT,
  'number-pad': UIKitTextField.KEYBOARD_TYPE.NUMBER_PAD,
  'decimal-pad': UIKitTextField.KEYBOARD_TYPE.DECIMAL_PAD,
  numeric: UIKitTextField.KEYBOARD_TYPE.NUMBERS_AND_PUNCTUATION,
  'email-address': UIKitTextField.KEYBOARD_TYPE.EMAIL_ADDRESS,
  'phone-pad': UIKitTextField.KEYBOARD_TYPE.PHONE_PAD,
  url: UIKitTextField.KEYBOARD_TYPE.URL
}

const RETURN_KEY = {
  default: UIKitTextField.RETURN_KEY_TYPE.DEFAULT,
  done: UIKitTextField.RETURN_KEY_TYPE.DONE,
  go: UIKitTextField.RETURN_KEY_TYPE.GO,
  next: UIKitTextField.RETURN_KEY_TYPE.NEXT,
  search: UIKitTextField.RETURN_KEY_TYPE.SEARCH,
  send: UIKitTextField.RETURN_KEY_TYPE.SEND
}

const CAPITALIZE = {
  none: UIKitTextField.TEXT_AUTOCAPITALIZATION_TYPE.NONE,
  sentences: UIKitTextField.TEXT_AUTOCAPITALIZATION_TYPE.SENTENCES,
  words: UIKitTextField.TEXT_AUTOCAPITALIZATION_TYPE.WORDS,
  characters: UIKitTextField.TEXT_AUTOCAPITALIZATION_TYPE.ALL_CHARACTERS
}

function font({ fontFamily, fontSize, fontWeight, fontStyle }) {
  const family = fontFamily === undefined ? null : fontFamily
  const size = fontSize === undefined ? DEFAULT_FONT_SIZE : fontSize
  const weight = style.weight(fontWeight) || 400
  const italic = style.italic(fontStyle)

  let resolved =
    family === null
      ? UIKitFont.systemFont(size, WEIGHTS[Math.min(Math.max(Math.round(weight / 100), 1), 9) - 1])
      : UIKitFont.withName(family, size) || UIKitFont.systemFont(size)

  let traits = 0

  if (italic) traits |= UIKitFontDescriptor.SYMBOLIC_TRAITS.ITALIC
  if (family !== null && weight >= 600) traits |= UIKitFontDescriptor.SYMBOLIC_TRAITS.BOLD

  if (traits !== 0) {
    resolved = UIKitFont.withDescriptor(resolved.fontDescriptor.withSymbolicTraits(traits), size)
  }

  return resolved
}

// Unlike AppKit, UIKit keeps the selection and keyboard settings on the
// control, so nothing waits for focus.
module.exports = class NativeTextInput extends NativeTextInputNode {
  constructor(opts) {
    super(opts)

    this._alignment = ALIGNMENT.natural

    this._text = this._multiline
      ? new UIKitTextView({ x: 0, y: 0, width: 0, height: 0 })
      : new UIKitTextField({ x: 0, y: 0, width: 0, height: 0 })

    if (this._multiline) {
      // A text view that cannot scroll grows to fit its text instead of keeping
      // the size Yoga gives it.
      this._text.scrollEnabled = true

      this._text.textContainerInset = { top: 0, left: 0, bottom: 0, right: 0 }
    } else {
      this._text.secureTextEntry = this._secureTextEntry
    }

    // Neither control can inset its text on four edges, so it sits inside a
    // painted view at the padding, as a `Text` does.
    this._native = new UIKitView({ x: 0, y: 0, width: 0, height: 0 })

    this._native.addSubview(this._text)

    this._painter = new Paint(this._native)

    this._text.on('didBeginEditing', this._focused.bind(this))
    this._text.on('didEndEditing', this._blurred.bind(this))
    this._text.on('didChange', this._changed.bind(this))
    this._text.on('didChangeSelection', this._moved.bind(this))

    const replaced = ({ location, length, string }) =>
      this._typed(string, location, location + length)

    if (this._multiline) {
      this._text.on('shouldChangeText', replaced)
    } else {
      this._text.on('shouldChangeCharacters', replaced)
      this._text.on('shouldReturn', () => this._submitted())
    }

    if (this._multiline === false) this._layout.measure = this._onmeasure.bind(this)
  }

  // Use the font's line height, since `sizeThatFits` depends on the glyphs and
  // makes a field with descenders taller than an empty one.
  _onmeasure(width, widthMode, height, heightMode) {
    const available = widthMode === constants.MEASURE_MODE.UNDEFINED ? Infinity : width

    const fitting = this._text.sizeThatFits(available, Infinity)

    return {
      width: available === Infinity ? fitting.width : width,
      height: Math.ceil(font(this._own).lineHeight)
    }
  }

  _read() {
    return this._text.text || ''
  }

  _write(value) {
    this._text.text = value
  }

  // A text view has no placeholder. A coloured placeholder is rebuilt when the
  // font or alignment changes, as it keeps its own.
  _placed() {
    if (this._multiline) return

    if (this._placeholderTextColor === null) {
      this._text.placeholder = this._placeholder

      return
    }

    const paragraph = new UIKitParagraphStyle()

    paragraph.alignment = this._alignment

    this._text.attributedPlaceholder = new UIKitAttributedString({
      string: this._placeholder,
      attributes: {
        font: font(this._own),
        foregroundColor: rgb(this._placeholderTextColor),
        paragraphStyle: paragraph
      }
    })
  }

  _editing(editable) {
    if (this._multiline) this._text.editable = editable
    else this._text.enabled = editable
  }

  _selected() {
    const { location, length } = this._text.selectedRange

    return { start: location, end: location + length }
  }

  _select(start, end) {
    this._text.selectedRange = { location: start, length: end - start }
  }

  // UIKit draws focus rings itself, and only for keyboard or pointer focus.
  _ringed(ring) {}

  _hinted() {
    this._text.keyboardType = KEYBOARD[this._keyboardType]
    this._text.returnKeyType = RETURN_KEY[this._returnKeyType]
    this._text.autocapitalizationType = CAPITALIZE[this._autoCapitalize]

    this._text.autocorrectionType = this._autoCorrect
      ? UIKitTextField.TEXT_AUTOCORRECTION_TYPE.YES
      : UIKitTextField.TEXT_AUTOCORRECTION_TYPE.NO
  }

  _focus() {
    this._text.becomeFirstResponder()
  }

  _blur() {
    this._text.resignFirstResponder()
  }

  _resized(width, height) {
    const { top, right, bottom, left } = this._padding

    this._text.frame = {
      x: left,
      y: top,
      width: Math.max(0, width - left - right),
      height: Math.max(0, height - top - bottom)
    }

    this._painter.resize(width, height)
  }

  _untransform() {
    this._painter.untransform()
  }

  _paint(properties) {
    this._painter.apply(properties)

    const inherited = this._inherit(properties)

    if (inherited) {
      this._text.font = font(this._own)

      this._text.textColor =
        this._own.color === undefined ? UIKitColor.labelColor : rgb(this._own.color)

      this._remeasure()
    }

    if ('textAlign' in properties) {
      this._alignment = ALIGNMENT[properties.textAlign]

      this._text.textAlignment = this._alignment
    }

    if (this._placeholderTextColor !== null && (inherited || 'textAlign' in properties)) {
      this._placed()
    }
  }

  _destroy() {
    this._native.removeFromSuperview()
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeTextInput }
    }
  }
}

function rgb(color) {
  const { red, green, blue, alpha } = style.color(color)

  return UIKitColor.rgb(red, green, blue, alpha)
}
