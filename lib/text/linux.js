const GTKFrameFixed = require('bare-gtk/frame-fixed')
const GTKLabel = require('bare-gtk/label')
const {
  EllipsizeMode,
  Justification,
  Overflow,
  PangoWrapMode,
  SCALE
} = require('bare-gtk/constants')
const { constants } = require('bare-yoga')

const NativeTextNode = require('../text-node')
const { measureMarkup } = require('./pango')
const Paint = require('../paint/linux')
const style = require('../style')

// GTK splits text alignment in two: where the lines sit in the box, and how a
// wrapped line fills it.
const ALIGNMENT = {
  left: [0, Justification.LEFT],
  center: [0.5, Justification.CENTER],
  right: [1, Justification.RIGHT],
  justify: [0, Justification.FILL],
  natural: [0, Justification.LEFT]
}

const WEIGHTS = [
  'Thin',
  'Ultra-Light',
  'Light',
  'Regular',
  'Medium',
  'Semi-Bold',
  'Bold',
  'Ultra-Bold',
  'Heavy'
]

function description({ fontFamily, fontSize, fontWeight, fontStyle }) {
  const parts = []

  // The comma ends the family list, so a family named after a style word is
  // not read as one.
  if (fontFamily !== undefined && fontFamily !== null) parts.push(`${fontFamily},`)

  parts.push(
    WEIGHTS[Math.min(Math.max(Math.round((style.weight(fontWeight) || 400) / 100), 1), 9) - 1]
  )

  if (style.italic(fontStyle)) parts.push('Italic')

  if (fontSize !== undefined) parts.push(`${fontSize}px`)

  return parts.join(' ')
}

function hex(value) {
  return Math.round(value * 255)
    .toString(16)
    .padStart(2, '0')
}

const ESCAPED = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }

function escape(text) {
  return text.replace(/[&<>"]/g, (character) => ESCAPED[character])
}

function span(run) {
  const attributes = [`font_desc="${escape(description(run.style))}"`]

  if (run.style.letterSpacing !== undefined) {
    attributes.push(`letter_spacing="${Math.round(run.style.letterSpacing * SCALE)}"`)
  }

  const lines = style.decoration(run.style.textDecorationLine)

  if (lines.includes('underline')) attributes.push('underline="single"')
  if (lines.includes('line-through')) attributes.push('strikethrough="true"')

  if (run.style.color !== undefined) {
    const { red, green, blue, alpha } = style.color(run.style.color)

    attributes.push(`foreground="#${hex(red)}${hex(green)}${hex(blue)}"`)

    if (alpha < 1) attributes.push(`alpha="${Math.max(Math.round(alpha * 65535), 1)}"`)
  }

  return `<span ${attributes.join(' ')}>${escape(run.text)}</span>`
}

module.exports = class NativeText extends NativeTextNode {
  constructor(text = '') {
    super(text)

    // A widget clips at its own edge, which includes its padding, so a label
    // filling the box cannot be cut at a line. The label instead sits inside a
    // box that paints, offset by the padding.
    this._text = new GTKLabel(null)

    this._native = new GTKFrameFixed()

    this._manager = this._native.layoutManager

    this._text.insertBefore(this._native, null)

    this._child = this._manager.getLayoutChild(this._text)

    this._painter = new Paint(this._native)

    // Yoga owns the box, so the label wraps into it rather than picking a width.
    this._text.wrap = true
    this._text.wrapMode = PangoWrapMode.WORD_CHAR
    this._text.xalign = 0
    this._text.yalign = 0

    this._markup = ''
    this._lineHeight = undefined

    this._layout.measure = this._onmeasure.bind(this)

    this._apply()
  }

  _onmeasure(width, widthMode, height, heightMode) {
    this._settle()

    const available = widthMode === constants.MEASURE_MODE.UNDEFINED ? Infinity : width

    const measured = measureMarkup(this._markup, available)

    return {
      width: measured.width + this._trailing,
      height: this._capped(measured.lines, measured.height)
    }
  }

  // Line height belongs to the paragraph rather than a run, so its attribute
  // wraps the whole markup.
  _applyText() {
    const runs = this._runs.map(span).join('')

    this._markup =
      this._lineHeight === undefined
        ? runs
        : `<span line_height="${Math.round(this._lineHeight * SCALE)}">${runs}</span>`

    this._text.setMarkup(this._markup)
  }

  // The label is placed inside the box, so the padding insets the text and the
  // clip lands on the text rather than past it.
  _resized(width, height) {
    this._settle()

    const { top, right, bottom, left } = this._padding

    this._child.frame = {
      x: left,
      y: top,
      width: Math.max(0, width - left - right),
      height: Math.max(0, height - top - bottom)
    }
  }

  // A label only counts lines when it may ellipsize, so a cut without a mark
  // relies on the box clipping the lines that do not fit.
  _truncated(lines, mode) {
    this._text.ellipsize = lines === 0 || mode === 'clip' ? EllipsizeMode.NONE : EllipsizeMode.END
    this._text.lines = lines === 0 ? -1 : lines

    this._clip()

    this._remeasure()
  }

  _clip() {
    const cutting = this._numberOfLines !== 0 && this._ellipsizeMode === 'clip'

    this._text.overflow = cutting ? Overflow.HIDDEN : Overflow.VISIBLE
  }

  _paint(properties) {
    this._painter.apply(properties)

    this._clip()

    const changed = this._inherit(properties)

    if ('textAlign' in properties) {
      const [xalign, justify] = ALIGNMENT[properties.textAlign] || ALIGNMENT.natural

      this._text.xalign = xalign
      this._text.justify = justify
    }

    if ('lineHeight' in properties) {
      this._lineHeight = properties.lineHeight

      return this._apply()
    }

    if (changed) this._apply()
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeText }
    }
  }
}
