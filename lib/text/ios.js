const UIKitView = require('bare-ui-kit/view')
const FoundationAttributedString = require('bare-foundation/attributed-string')
const FoundationMutableAttributedString = require('bare-foundation/mutable-attributed-string')
const UIKitColor = require('bare-ui-kit/color')
const UIKitFont = require('bare-ui-kit/font')
const UIKitFontDescriptor = require('bare-ui-kit/font-descriptor')
const UIKitLabel = require('bare-ui-kit/label')
const UIKitMutableParagraphStyle = require('bare-ui-kit/mutable-paragraph-style')
const {
  AttributedStringKey,
  TextAlignment,
  LineBreakMode,
  UnderlineStyle
} = require('bare-ui-kit/constants')
const { constants } = require('bare-yoga')

const NativeTextNode = require('../text-node')
const CoreText = require('./core-text')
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

const CACHE_LIMIT = 4096

const fonts = new Map()

// A family only has the faces it was drawn with, and a descriptor can only ask
// for bold, which CSS calls 600 and up. Only the system font has every weight.
function font({ fontFamily, fontSize, fontWeight, fontStyle }) {
  const family = fontFamily === undefined ? null : fontFamily
  const size = fontSize === undefined ? DEFAULT_FONT_SIZE : fontSize
  const weight = style.weight(fontWeight) || 400
  const italic = style.italic(fontStyle)

  const key = `${family}\u0000${size}\u0000${weight}\u0000${italic}`

  let resolved = fonts.get(key)

  if (resolved !== undefined) return resolved

  resolved =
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

  if (fonts.size === CACHE_LIMIT) fonts.delete(fonts.keys().next().value)

  fonts.set(key, resolved)

  return resolved
}

const paragraphs = new Map()

// A label ignores its own alignment for an attributed string, so alignment
// goes in the paragraph style. A requested line height is set as both the
// minimum and the maximum.
function paragraph(alignment, height) {
  const key = `${alignment}:${height}`

  let resolved = paragraphs.get(key)

  if (resolved === undefined) {
    resolved = new UIKitMutableParagraphStyle()
    resolved.alignment = alignment

    if (height !== undefined) {
      resolved.minimumLineHeight = height
      resolved.maximumLineHeight = height
    }

    paragraphs.set(key, resolved)
  }

  return resolved
}

const BREAK = {
  tail: LineBreakMode.ByTruncatingTail,
  clip: LineBreakMode.ByClipping
}

function foreground(color) {
  if (color === undefined) return UIKitColor.labelColor

  const { red, green, blue, alpha } = style.color(color)

  return UIKitColor.colorWithRed(red, green, blue, alpha)
}

module.exports = class NativeText extends NativeTextNode {
  constructor(text = '') {
    super(text)

    this._text = new UIKitLabel()

    // Neither `NSTextField` nor `UILabel` supports padding, so the text sits
    // inside a view that paints, offset by the padding.
    this._native = new UIKitView()

    this._native.insertSubviewAtIndex(this._text, 0)

    this._painter = new Paint(this._native)

    // Wrap to the box Yoga decides rather than the default single line.
    this._text.numberOfLines = 0
    this._text.lineBreakMode = LineBreakMode.ByWordWrapping

    this._framesetter = null

    this._attributed = null
    this._alignment = ALIGNMENT.natural
    this._lineHeight = 0
    this._lineSpacing = undefined

    this._layout.measure = this._onmeasure.bind(this)

    this._apply()
  }

  _onmeasure(width, widthMode, height, heightMode) {
    this._settle()

    const available = widthMode === constants.MEASURE_MODE.UNDEFINED ? Infinity : width

    const measured = CoreText.measure(this._framesetter, available)

    // A label puts each line on an integer baseline, so the height uses the
    // control's line height rather than Core Text's.
    return {
      width: measured.width,
      height: this._capped(measured.lines, measured.lines * this._lineHeight)
    }
  }

  _applyText() {
    this._attributed = this._build()

    this._framesetter = CoreText.framesetter(this._attributed)

    this._text.attributedText = this._attributed

    // The string's paragraph style resets the label's line break mode, so the
    // limit is applied again. The React renderer writes in exactly that order.
    this._truncated(this._numberOfLines, this._ellipsizeMode)
  }

  _build() {
    const string = new FoundationMutableAttributedString('')
    const paragraphStyle = paragraph(this._alignment, this._lineSpacing)

    let height = 0

    for (const run of this._runs) {
      const face = font(run.style)

      const { letterSpacing } = run.style

      const lines = style.decoration(run.style.textDecorationLine)

      string.appendAttributedString(
        new FoundationAttributedString(run.text, {
          [AttributedStringKey.Font]: face,
          [AttributedStringKey.ForegroundColor]: foreground(run.style.color),
          [AttributedStringKey.ParagraphStyle]: paragraphStyle,
          ...(letterSpacing === undefined ? {} : { [AttributedStringKey.Kern]: letterSpacing }),
          ...(lines.includes('underline')
            ? { [AttributedStringKey.UnderlineStyle]: UnderlineStyle.Single }
            : {}),
          ...(lines.includes('line-through')
            ? { [AttributedStringKey.StrikethroughStyle]: UnderlineStyle.Single }
            : {})
        })
      )

      height = Math.max(height, Math.ceil(face.lineHeight))
    }

    this._lineHeight =
      this._lineSpacing === undefined
        ? height === 0
          ? Math.ceil(font(this._own).lineHeight)
          : height
        : this._lineSpacing

    return string
  }

  _resized(width, height) {
    this._settle()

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

  _truncated(lines, mode) {
    this._text.numberOfLines = lines

    // A truncating paragraph style stops the text wrapping, so the label
    // truncates instead.
    this._text.lineBreakMode = lines === 0 ? LineBreakMode.ByWordWrapping : BREAK[mode]
  }

  _paint(properties) {
    this._painter.apply(properties)

    let changed = this._inherit(properties)

    if ('textAlign' in properties) {
      this._alignment = ALIGNMENT[properties.textAlign]
      changed = true
    }

    if ('lineHeight' in properties) {
      this._lineSpacing = properties.lineHeight
      changed = true
    }

    if (changed) this._apply()
  }

  _destroy() {
    this._native.removeFromSuperview()
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeText }
    }
  }
}
