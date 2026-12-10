const FoundationAttributedString = require('bare-foundation/attributed-string')
const AppKitColor = require('bare-app-kit/color')
const AppKitFont = require('bare-app-kit/font')
const AppKitFontDescriptor = require('bare-app-kit/font-descriptor')
const AppKitParagraphStyle = require('bare-app-kit/paragraph-style')
const AppKitScrollView = require('bare-app-kit/scroll-view')
const AppKitSecureTextField = require('bare-app-kit/secure-text-field')
const AppKitTextField = require('bare-app-kit/text-field')
const AppKitTextView = require('bare-app-kit/text-view')
const {
  AttributedStringKey,
  BorderType,
  FocusRingType,
  TextAlignment
} = require('bare-app-kit/graphics')
const { constants } = require('bare-yoga')

const NativeTextInputNode = require('../text-input-node')
const NativeAppKitView = require('../view/app-kit')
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
  AppKitFont.Weight.UltraLight,
  AppKitFont.Weight.Thin,
  AppKitFont.Weight.Light,
  AppKitFont.Weight.Regular,
  AppKitFont.Weight.Medium,
  AppKitFont.Weight.Semibold,
  AppKitFont.Weight.Bold,
  AppKitFont.Weight.Heavy,
  AppKitFont.Weight.Black
]

const DEFAULT_FONT_SIZE = 13

// `maxSize` requires a finite size.
const LIMIT = 1e7

function font({ fontFamily, fontSize, fontWeight, fontStyle }) {
  const family = fontFamily === undefined ? null : fontFamily
  const size = fontSize === undefined ? DEFAULT_FONT_SIZE : fontSize
  const weight = style.weight(fontWeight) || 400
  const italic = style.italic(fontStyle)

  let resolved =
    family === null
      ? AppKitFont.systemFontOfSize(
          size,
          WEIGHTS[Math.min(Math.max(Math.round(weight / 100), 1), 9) - 1]
        )
      : AppKitFont.fontWithNameSize(family, size) || AppKitFont.systemFontOfSize(size)

  let traits = 0

  if (italic) traits |= AppKitFontDescriptor.SymbolicTraits.Italic
  if (family !== null && weight >= 600) traits |= AppKitFontDescriptor.SymbolicTraits.Bold

  if (traits !== 0) {
    resolved = AppKitFont.fontWithDescriptorSize(
      resolved.fontDescriptor.fontDescriptorWithSymbolicTraits(traits),
      size
    )
  }

  return resolved
}

module.exports = class NativeTextInput extends NativeTextInputNode {
  constructor(opts) {
    super(opts)

    this._scroll = null
    this._alignment = ALIGNMENT.natural

    if (this._multiline) {
      this._text = new AppKitTextView()

      this._text.textContainerInset = { width: 0, height: 0 }

      // Match the field, which has no line fragment padding.
      this._text.textContainer.lineFragmentPadding = 0
      this._text.richText = false

      // AppKit needs a scroll view for multiline text, and only the scroll view
      // draws a focus ring.
      this._text.verticallyResizable = true
      this._text.horizontallyResizable = false
      this._text.minSize = { width: 0, height: 0 }
      this._text.maxSize = { width: LIMIT, height: LIMIT }

      this._scroll = new AppKitScrollView()

      this._scroll.documentView = this._text
      this._scroll.hasVerticalScroller = true
      this._scroll.autohidesScrollers = true
      this._scroll.drawsBackground = false
      this._scroll.borderType = BorderType.NoBorder
    } else {
      const Field = this._secureTextEntry ? AppKitSecureTextField : AppKitTextField

      this._text = new Field()

      this._text.bordered = false

      // Also centres the line vertically, as on the web.
      this._text.usesSingleLineMode = true

      // The control action fires on return.
      this._text.on('change', this._submitted.bind(this))

      this._layout.measure = this._onmeasure.bind(this)
    }

    // Neither control can inset its text on four edges, so it sits inside a
    // painted view at the padding, as a `Text` does.
    this._native = new NativeAppKitView()

    this._native.wantsLayer = true

    this._native.addSubview(this._scroll ?? this._text)

    this._text.drawsBackground = false

    // Without a bezel the field has no focus ring, so request one. A text view's
    // ring is drawn by its scroll view.
    this._ringed(true)

    this._painter = new Paint(this._native)

    this._text.on('didChange', this._changed.bind(this))

    // `didBeginEditing` only fires once the user types, so focus is tracked
    // through the responder chain instead.
    this._text.on('becomeFirstResponder', this._attached.bind(this))
    this._text.on('didEndEditing', this._blurred.bind(this))

    this._text.on('didChangeSelection', this._moved.bind(this))

    this._text.shouldChangeTextInRange = (location, length, string) => {
      this._typed(string, location, location + length)

      return true
    }
  }

  // A field edits through the window's shared field editor, which only exists
  // while focused. A text view is its own editor.
  get _editor() {
    return this._multiline ? this._text : this._text.currentEditor()
  }

  // Apply what was requested before the field editor existed. The base class
  // restores the selection.
  _attached() {
    this._focused()

    this._hinted()
  }

  // Height is the line plus the cell insets. The text never affects the width.
  _onmeasure(width, widthMode, height, heightMode) {
    const fitting = this._text.fittingSize

    return {
      width: widthMode === constants.MEASURE_MODE.UNDEFINED ? fitting.width : width,
      height: fitting.height
    }
  }

  _selected() {
    const editor = this._editor

    if (editor === null) {
      const remembered = this._selection

      return remembered === null ? { start: 0, end: 0 } : { ...remembered }
    }

    const { location, length } = editor.selectedRange

    return { start: location, end: location + length }
  }

  _select(start, end) {
    const editor = this._editor

    if (editor !== null) editor.selectedRange = { location: start, length: end - start }
  }

  // These live on the field editor, so they are written whenever one exists.
  _hinted() {
    const editor = this._editor

    if (editor === null) return

    editor.continuousSpellCheckingEnabled = this._autoCorrect
    editor.automaticSpellingCorrectionEnabled = this._autoCorrect
  }

  _read() {
    return this._multiline ? this._text.string : this._text.stringValue
  }

  _write(value) {
    if (this._multiline) this._text.string = value
    else this._text.stringValue = value
  }

  // A text view has no placeholder, as in UIKit. A coloured placeholder does
  // not take the field's font or alignment, so it is rebuilt when they change.
  _placed() {
    if (this._multiline) return

    if (this._placeholderTextColor === null) {
      this._text.placeholderAttributedString = null
      this._text.placeholderString = this._placeholder

      return
    }

    const paragraph = new AppKitParagraphStyle()

    paragraph.alignment = this._alignment

    this._text.placeholderAttributedString = new FoundationAttributedString(this._placeholder, {
      [AttributedStringKey.Font]: font(this._own),
      [AttributedStringKey.ForegroundColor]: rgb(this._placeholderTextColor),
      [AttributedStringKey.ParagraphStyle]: paragraph
    })
  }

  _editing(editable) {
    this._text.editable = editable
    this._text.selectable = editable
  }

  _ringed(ring) {
    const view = this._scroll ?? this._text

    view.focusRingType = ring ? FocusRingType.Exterior : FocusRingType.None
  }

  _focus() {
    const window = this._native.window

    if (window !== null) window.makeFirstResponder(this._text)
  }

  _blur() {
    const window = this._native.window

    if (window !== null) window.makeFirstResponder(null)
  }

  _resized(width, height) {
    const { top, right, bottom, left } = this._padding

    const box = {
      x: left,
      y: top,
      width: Math.max(0, width - left - right),
      height: Math.max(0, height - top - bottom)
    }

    if (this._scroll === null) this._text.frame = box
    else {
      this._scroll.frame = box

      this._text.frame = { x: 0, y: 0, ...this._scroll.contentSize }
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
        this._own.color === undefined ? AppKitColor.labelColor : rgb(this._own.color)

      this._remeasure()
    }

    if ('textAlign' in properties) {
      this._alignment = ALIGNMENT[properties.textAlign]

      this._text.alignment = this._alignment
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

  return AppKitColor.colorWithSRGBRed(red, green, blue, alpha)
}
