const CoreGraphicsPath = require('bare-core-graphics/path')
const CoreTextFramesetter = require('bare-core-text/framesetter')
const FoundationMutableAttributedString = require('bare-foundation/mutable-attributed-string')

const style = require('../style')

exports.build = function build(
  runs,
  paragraph,
  { AttributedStringKey, UnderlineStyle, font, foreground, lineHeight }
) {
  const string = runs.length === 1 ? null : new FoundationMutableAttributedString('')
  const spans = runs.length > 1 ? new Map() : null
  let height = 0

  for (const run of runs) {
    const face = font(run.style)
    const { color, letterSpacing } = run.style
    const lines = style.decoration(run.style.textDecorationLine)
    let span = spans && spans.get(face)

    if (
      !span ||
      span.color !== color ||
      span.letterSpacing !== letterSpacing ||
      span.lines !== lines ||
      typeof color === 'object'
    ) {
      const value = new FoundationMutableAttributedString(run.text, {
        [AttributedStringKey.Font]: face,
        [AttributedStringKey.ForegroundColor]: foreground(color),
        [AttributedStringKey.ParagraphStyle]: paragraph,
        ...(letterSpacing === undefined ? {} : { [AttributedStringKey.Kern]: letterSpacing }),
        ...(lines.includes('underline')
          ? { [AttributedStringKey.UnderlineStyle]: UnderlineStyle.Single }
          : {}),
        ...(lines.includes('line-through')
          ? { [AttributedStringKey.StrikethroughStyle]: UnderlineStyle.Single }
          : {})
      })

      if (runs.length === 1) return { string: value, height: lineHeight(face) }

      span = { value, text: run.text, color, letterSpacing, lines }
      spans.set(face, span)
      height = Math.max(height, lineHeight(face))
    } else if (span.text !== run.text) {
      span.value.replaceCharactersInRangeWithString(0, span.text.length, run.text)
      span.text = run.text
    }

    // Appending copies the characters and attributes, so the span can be reused.
    string.appendAttributedString(span.value)
  }

  return { string, height }
}

// Measures text with Core Text rather than the control, which keeps the
// result identical on both Apple platforms.
exports.measure = function measure(framesetter, width, height = 0, string) {
  // An exact width only needs the line count if all the text fits.
  if (width > 0 && height > 0 && Number.isFinite(height)) {
    const path = CoreGraphicsPath.createWithRect(0, 0, width, height, null)
    const frame = framesetter.createFrame(0, 0, path, null)

    if (frame.getVisibleStringRange().length === string.length) {
      return { width, lines: frame.getLines().length }
    }
  }

  const { result, fitRange } = framesetter.suggestFrameSizeWithConstraints(
    0,
    0,
    null,
    width,
    Infinity
  )

  const measured = Math.ceil(result.width)

  // The frame holds only the text that fit, so twice its height leaves room
  // for rounding without counting a line that was left out.
  const frame = framesetter.createFrame(
    fitRange.location,
    fitRange.length,
    CoreGraphicsPath.createWithRect(
      0,
      0,
      width === Infinity ? measured : width,
      Math.ceil(result.height) * 2,
      null
    ),
    null
  )

  return { width: measured, height: result.height, lines: frame.getLines().length }
}

exports.framesetter = function framesetter(string) {
  return CoreTextFramesetter.createWithAttributedString(string)
}
