const FoundationAttributedString = require('bare-foundation/attributed-string')
const FoundationMutableAttributedString = require('bare-foundation/mutable-attributed-string')
const { AttributedStringKey, TextAlignment, UnderlineStyle } = require('bare-app-kit/graphics')
const AppKitColor = require('bare-app-kit/color')
const AppKitFont = require('bare-app-kit/font')
const AppKitFontDescriptor = require('bare-app-kit/font-descriptor')
const AppKitParagraphStyle = require('bare-app-kit/paragraph-style')
const AppKitTextField = require('bare-app-kit/text-field')
const { constants } = require('bare-yoga')

const NativeTextNode = require('../text-node')
const CoreText = require('./core-text')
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

  if (fonts.size === CACHE_LIMIT) fonts.delete(fonts.keys().next().value)

  fonts.set(key, resolved)

  return resolved
}

const paragraphs = new Map()

// A cell ignores its own alignment for an attributed string, so alignment
// goes in the paragraph style. A requested line height is set as both the
// minimum and the maximum.
function paragraph(alignment, height) {
  const key = `${alignment}:${height}`

  let resolved = paragraphs.get(key)

  if (resolved === undefined) {
    resolved = new AppKitParagraphStyle()
    resolved.alignment = alignment

    if (height !== undefined) {
      resolved.minimumLineHeight = height
      resolved.maximumLineHeight = height
    }

    paragraphs.set(key, resolved)
  }

  return resolved
}

function foreground(color) {
  if (color === undefined) return AppKitColor.labelColor

  const { red, green, blue, alpha } = style.color(color)

  return AppKitColor.colorWithSRGBRed(red, green, blue, alpha)
}

// Each line sits on an integer baseline, so the parts round up separately.
// Rounding the sum can come out a point short and lose the last line.
function lineHeight(font) {
  return Math.ceil(font.ascender) + Math.ceil(-font.descender) + Math.ceil(font.leading)
}

// `NSTextField` insets its text, so a box measured from the glyphs alone
// drops the last word. The inset belongs to the cell, so it is measured once.
let inset = null

function cellInset() {
  if (inset === null) {
    const probe = new AppKitTextField()

    probe.editable = false
    probe.selectable = false
    probe.bordered = false
    probe.drawsBackground = false
    probe.font = AppKitFont.systemFontOfSize(DEFAULT_FONT_SIZE)
    probe.stringValue = 'M'

    const { width } = CoreText.measure(
      CoreText.framesetter(
        new FoundationAttributedString('M', { [AttributedStringKey.Font]: probe.font })
      ),
      Infinity
    )

    inset = probe.fittingSize.width - width
  }

  return inset
}

module.exports = class NativeText extends NativeTextNode {
  constructor(text = '') {
    super(text)

    this._text = new AppKitTextField()

    // Neither `NSTextField` nor `UILabel` supports padding, so the text sits
    // inside a view that paints, offset by the padding.
    this._native = new NativeAppKitView()

    this._native.wantsLayer = true

    this._native.addSubview(this._text)

    // The field may track a press itself rather than pass it on, so presses go
    // to the view around the text instead.
    this._native.targets = false

    this._painter = new Paint(this._native)

    this._text.editable = false
    this._text.selectable = false
    this._text.bordered = false
    this._text.drawsBackground = false

    this._framesetter = null

    this._attributed = null
    this._alignment = ALIGNMENT.natural
    this._lineSpacing = undefined
    this._lineHeight = 0

    this._layout.measure = this._onmeasure.bind(this)

    this._apply()
  }

  _onmeasure(width, widthMode, height, heightMode) {
    this._settle()

    const inset = cellInset()

    // The text wraps inside the cell inset, not the box.
    const available =
      widthMode === constants.MEASURE_MODE.UNDEFINED ? Infinity : Math.max(0, width - inset)

    const measured = CoreText.measure(this._framesetter, available)

    return {
      width: measured.width + inset,
      height: this._capped(measured.lines, measured.lines * this._lineHeight)
    }
  }

  _applyText() {
    this._attributed = this._build()

    this._framesetter = CoreText.framesetter(this._attributed)

    this._text.attributedStringValue = this._attributed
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

      height = Math.max(height, lineHeight(face))
    }

    this._lineHeight =
      this._lineSpacing === undefined
        ? height === 0
          ? lineHeight(font(this._own))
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
    this._text.maximumNumberOfLines = lines

    // A truncating paragraph style stops the text wrapping, and it overrides the
    // cell's break mode, so the string wraps and the field truncates instead.
    this._text.cell.truncatesLastVisibleLine = lines !== 0 && mode === 'tail'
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
