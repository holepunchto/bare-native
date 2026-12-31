const WinUIFontFamily = require('bare-win-ui/font-family')
const WinUIRun = require('bare-win-ui/run')
const WinUISolidColorBrush = require('bare-win-ui/solid-color-brush')
const WinUICanvas = require('bare-win-ui/canvas')
const WinUITextBlock = require('bare-win-ui/text-block')
const {
  FontStyle,
  LineStackingStrategy,
  TextAlignment,
  TextDecorations,
  TextTrimming,
  TextWrapping
} = require('bare-win-ui/enums')
const { constants } = require('bare-yoga')

const NativeTextNode = require('../text-node')
const Paint = require('../paint/win32')
const style = require('../style')

const ALIGNMENT = {
  left: TextAlignment.Left,
  center: TextAlignment.Center,
  right: TextAlignment.Right,
  justify: TextAlignment.Justify,
  natural: TextAlignment.Start
}

const DEFAULT_FONT_SIZE = 14

const CACHE_LIMIT = 4096

const families = new Map()

function family(name) {
  let resolved = families.get(name)

  if (resolved === undefined) {
    resolved = new WinUIFontFamily(name)

    if (families.size === CACHE_LIMIT) families.delete(families.keys().next().value)

    families.set(name, resolved)
  }

  return resolved
}

module.exports = class NativeText extends NativeTextNode {
  constructor(text = '') {
    super(text)

    // A `TextBlock` has no background or border, so it sits in a canvas that
    // draws them.
    this._native = new WinUICanvas()

    this._text = new WinUITextBlock()
    this._text.textWrapping = TextWrapping.Wrap

    this._native.children.insertAt(0, this._text)

    this._painter = new Paint(this._native, { panel: true })

    this._defaults = {
      fontFamily: this._text.fontFamily,
      foreground: this._text.foreground
    }

    this._inlines = this._text.inlines

    this._layout.measure = this._onmeasure.bind(this)

    this._apply()
  }

  // The size Yoga set on the element would come back as its desired size, so
  // it is set to `Auto` (`NaN` in XAML) while measuring. It is restored rather
  // than left to `_place`, because a node whose layout did not change is never
  // placed again.
  _onmeasure(width, widthMode, height, heightMode) {
    this._settle()

    const box = { width: this._text.width, height: this._text.height }

    this._text.width = NaN
    this._text.height = NaN

    this._text.measure(widthMode === constants.MEASURE_MODE.UNDEFINED ? Infinity : width, Infinity)

    const measured = this._text.desiredSize

    this._text.width = box.width
    this._text.height = box.height

    return { width: measured.width + this._trailing, height: measured.height }
  }

  _applyText() {
    this._inlines.clear()

    for (const run of this._runs) {
      const inline = new WinUIRun()

      const size = run.style.fontSize === undefined ? DEFAULT_FONT_SIZE : run.style.fontSize

      inline.text = run.text
      inline.fontSize = size

      // WinUI counts character spacing in thousandths of the font size.
      if (run.style.letterSpacing !== undefined) {
        inline.characterSpacing = Math.round((run.style.letterSpacing / size) * 1000)
      }

      const lines = style.decoration(run.style.textDecorationLine)

      inline.textDecorations =
        (lines.includes('underline') ? TextDecorations.Underline : 0) |
        (lines.includes('line-through') ? TextDecorations.Strikethrough : 0)
      inline.fontFamily =
        run.style.fontFamily === undefined || run.style.fontFamily === null
          ? this._defaults.fontFamily
          : family(run.style.fontFamily)
      inline.fontWeight = { weight: style.weight(run.style.fontWeight) || 400 }
      inline.fontStyle = style.italic(run.style.fontStyle) ? FontStyle.Italic : FontStyle.Normal

      if (run.style.color === undefined) {
        inline.foreground = this._defaults.foreground
      } else {
        const { red, green, blue, alpha } = style.color(run.style.color)

        inline.foreground = new WinUISolidColorBrush({
          a: Math.round(alpha * 255),
          r: Math.round(red * 255),
          g: Math.round(green * 255),
          b: Math.round(blue * 255)
        })
      }

      this._inlines.append(inline)
    }
  }

  _resized(width, height) {
    this._settle()

    const { top, right, bottom, left } = this._padding

    WinUICanvas.setLeft(this._text, left)
    WinUICanvas.setTop(this._text, top)

    this._text.width = Math.max(0, width - left - right)
    this._text.height = Math.max(0, height - top - bottom)

    this._painter.resize(width, height)
  }

  // A block applies the line limit itself, so its measurement is already capped.
  _truncated(lines, mode) {
    this._text.maxLines = lines
    this._text.textTrimming = mode === 'clip' ? TextTrimming.Clip : TextTrimming.WordEllipsis

    this._remeasure()
  }

  _paint(properties) {
    this._painter.apply(properties)

    let changed = this._inherit(properties)

    if ('textAlign' in properties) {
      this._text.textAlignment = ALIGNMENT[properties.textAlign]
    }

    // A line height of zero is the font's own.
    if ('lineHeight' in properties) {
      const { lineHeight } = properties

      this._text.lineHeight = lineHeight === undefined ? 0 : lineHeight
      this._text.lineStackingStrategy =
        lineHeight === undefined || lineHeight === 0
          ? LineStackingStrategy.MaxHeight
          : LineStackingStrategy.BlockLineHeight

      changed = true
    }

    if (changed) this._apply()
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeText }
    }
  }
}
