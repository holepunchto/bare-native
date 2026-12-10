const FoundationAttributedString = require('bare-foundation/attributed-string')
const UIKitColor = require('bare-ui-kit/color')
const UIKitFont = require('bare-ui-kit/font')
const UIKitFontDescriptor = require('bare-ui-kit/font-descriptor')
const UIKitMutableParagraphStyle = require('bare-ui-kit/mutable-paragraph-style')
const UIKitTextField = require('bare-ui-kit/text-field')
const {
  AttributedStringKey,
  TextAlignment,
  KeyboardType,
  ReturnKeyType,
  TextAutocapitalizationType,
  TextAutocorrectionType
} = require('bare-ui-kit/constants')
const UIKitTextView = require('bare-ui-kit/text-view')
const UIKitView = require('bare-ui-kit/view')
const { constants } = require('bare-yoga')

const NativeTextInputNode = require('../text-input-node')
const Paint = require('../paint/apple')
const style = require('../style')

const ALIGNMENT = {
  left: TextAlignment.Left,
  center: TextAlignment.Center,
  right: TextAlignment.Right,
  justify: TextAlignment.Justified,
  natural: TextAlignment.Natural
}

const WEIGHTS = [
  UIKitFont.Weight.UltraLight,
  UIKitFont.Weight.Thin,
  UIKitFont.Weight.Light,
  UIKitFont.Weight.Regular,
  UIKitFont.Weight.Medium,
  UIKitFont.Weight.Semibold,
  UIKitFont.Weight.Bold,
  UIKitFont.Weight.Heavy,
  UIKitFont.Weight.Black
]

const DEFAULT_FONT_SIZE = 17

const KEYBOARD = {
  default: KeyboardType.Default,
  'number-pad': KeyboardType.NumberPad,
  'decimal-pad': KeyboardType.DecimalPad,
  numeric: KeyboardType.NumbersAndPunctuation,
  'email-address': KeyboardType.EmailAddress,
  'phone-pad': KeyboardType.PhonePad,
  url: KeyboardType.URL
}

const RETURN_KEY = {
  default: ReturnKeyType.Default,
  done: ReturnKeyType.Done,
  go: ReturnKeyType.Go,
  next: ReturnKeyType.Next,
  search: ReturnKeyType.Search,
  send: ReturnKeyType.Send
}

const CAPITALIZE = {
  none: TextAutocapitalizationType.None,
  sentences: TextAutocapitalizationType.Sentences,
  words: TextAutocapitalizationType.Words,
  characters: TextAutocapitalizationType.AllCharacters
}

function font({ fontFamily, fontSize, fontWeight, fontStyle }) {
  const family = fontFamily === undefined ? null : fontFamily
  const size = fontSize === undefined ? DEFAULT_FONT_SIZE : fontSize
  const weight = style.weight(fontWeight) || 400
  const italic = style.italic(fontStyle)

  let resolved =
    family === null
      ? UIKitFont.systemFontOfSize(
          size,
          WEIGHTS[Math.min(Math.max(Math.round(weight / 100), 1), 9) - 1]
        )
      : UIKitFont.fontWithName(family, size) || UIKitFont.systemFontOfSize(size)

  let traits = 0

  if (italic) traits |= UIKitFontDescriptor.SymbolicTraits.TraitItalic
  if (family !== null && weight >= 600) traits |= UIKitFontDescriptor.SymbolicTraits.TraitBold

  if (traits !== 0) {
    resolved = UIKitFont.fontWithDescriptor(
      resolved.fontDescriptor.fontDescriptorWithSymbolicTraits(traits),
      size
    )
  }

  return resolved
}

// Unlike AppKit, UIKit keeps the selection and keyboard settings on the
// control, so nothing waits for focus.
module.exports = class NativeTextInput extends NativeTextInputNode {
  constructor(opts) {
    super(opts)

    this._alignment = ALIGNMENT.natural

    this._text = this._multiline ? new UIKitTextView() : new UIKitTextField()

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
    this._native = new UIKitView()

    this._native.addSubview(this._text)

    this._painter = new Paint(this._native)

    this._text.on('didBeginEditing', this._focused.bind(this))
    this._text.on('didEndEditing', this._blurred.bind(this))
    // A text field reports edits as its action, and a text view as a delegate.
    this._text.on(this._multiline ? 'didChange' : 'change', this._changed.bind(this))
    this._text.on('didChangeSelection', this._moved.bind(this))

    // UIKit asks before an edit and on return, and is always let go ahead.
    const replaced = (location, length, string) => {
      this._typed(string, location, location + length)

      return true
    }

    if (this._multiline) {
      this._text.shouldChangeTextInRange = replaced
    } else {
      this._text.shouldChangeCharactersInRange = replaced
      this._text.shouldReturn = () => {
        this._submitted()

        return true
      }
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

    const paragraph = new UIKitMutableParagraphStyle()

    paragraph.alignment = this._alignment

    this._text.attributedPlaceholder = new FoundationAttributedString(this._placeholder, {
      [AttributedStringKey.Font]: font(this._own),
      [AttributedStringKey.ForegroundColor]: rgb(this._placeholderTextColor),
      [AttributedStringKey.ParagraphStyle]: paragraph
    })
  }

  _editing(editable) {
    if (this._multiline) this._text.editable = editable
    else this._text.enabled = editable
  }

  _selected() {
    if (this._multiline) {
      const { location, length } = this._text.selectedRange

      return { start: location, end: location + length }
    }

    // A field selects with opaque positions, which are turned into offsets.
    const field = this._text
    const range = field.selectedTextRange

    if (range === null) return { start: 0, end: 0 }

    const start = field.offsetFromPosition(field.beginningOfDocument, range.start)

    return { start, end: start + field.offsetFromPosition(range.start, range.end) }
  }

  _select(start, end) {
    if (this._multiline) {
      this._text.selectedRange = { location: start, length: end - start }

      return
    }

    const field = this._text
    const from = field.positionFromPositionOffset(field.beginningOfDocument, start)
    const to = from === null ? null : field.positionFromPositionOffset(from, end - start)

    if (to !== null) field.selectedTextRange = field.textRangeFromPosition(from, to)
  }

  // UIKit draws focus rings itself, and only for keyboard or pointer focus.
  _ringed(ring) {}

  _hinted() {
    this._text.keyboardType = KEYBOARD[this._keyboardType]
    this._text.returnKeyType = RETURN_KEY[this._returnKeyType]
    this._text.autocapitalizationType = CAPITALIZE[this._autoCapitalize]

    this._text.autocorrectionType = this._autoCorrect
      ? TextAutocorrectionType.Yes
      : TextAutocorrectionType.No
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

  return UIKitColor.colorWithRed(red, green, blue, alpha)
}
