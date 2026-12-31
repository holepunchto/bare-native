const CoreGraphicsPath = require('bare-core-graphics/path')
const CoreTextFramesetter = require('bare-core-text/framesetter')
const FoundationMutableAttributedString = require('bare-foundation/mutable-attributed-string')

const style = require('../style')

// Each new word needs two native measurements. Use a frame for sparse repeats.
const MIN_REUSE = 16
const BREAK_TOLERANCE = 1 / 64

exports.build = function build(
  runs,
  paragraph,
  { AttributedStringKey, UnderlineStyle, font, foreground, lineHeight },
  previous
) {
  if (previous && previous.runs && previous.paragraph === paragraph) {
    const edited = replaceText(previous, runs, font)
    if (edited) return edited
  }

  const string = runs.length === 1 ? null : new FoundationMutableAttributedString('')
  const spans = runs.length > 1 ? new Map() : null
  let height = 0
  let words = runs.length >= MIN_REUSE
  let distinct = 0

  for (let i = 0; i < runs.length; i++) {
    const run = runs[i]
    const face = font(run.style)
    const { color, letterSpacing } = run.style
    const lines = style.decoration(run.style.textDecorationLine)
    let span = spans && spans.get(face)

    if (!span || !matches(span.style, face, color, letterSpacing, lines)) {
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

      span = { value, text: run.text, style: { face, color, letterSpacing, lines } }
      spans.set(face, span)
      height = Math.max(height, lineHeight(face))
    } else if (span.text !== run.text) {
      span.value.replaceCharactersInRangeWithString(0, span.text.length, run.text)
      span.text = run.text
    }

    if (words) {
      if (!span.words) span.words = new Map()
      const cached = span.words.get(run.text)

      if (cached && run.text[0] === ' ') runs[i] = cached
      else if (++distinct * MIN_REUSE > runs.length || !isWord(run, i)) words = false
      else span.words.set(run.text, run)
    }

    run.style = span.style

    // Appending copies the characters and attributes, so the span can be reused.
    string.appendAttributedString(span.value)
  }

  return { string, height, runs, words, paragraph }
}

// Only independent, space-separated words in the system font.
function isWord({ text, style }, index) {
  return (
    style.fontFamily === undefined &&
    style.letterSpacing === undefined &&
    typeof style.color !== 'object' &&
    (index === 0 || text[0] === ' ') &&
    /^ ?[A-Za-z0-9]+$/.test(text)
  )
}

function matches(previous, face, color, letterSpacing, lines) {
  return (
    previous.face === face &&
    previous.color === color &&
    typeof color !== 'object' &&
    previous.letterSpacing === letterSpacing &&
    previous.lines === lines
  )
}

function replaceText(previous, runs, font) {
  const before = previous.runs
  if (runs.length !== before.length) return

  const changed = []
  let offset = 0

  for (let i = 0; i < runs.length; i++) {
    const run = runs[i]
    const { color, letterSpacing, textDecorationLine } = run.style
    const lines = style.decoration(textDecorationLine)

    if (!matches(before[i].style, font(run.style), color, letterSpacing, lines)) return

    if (run.text !== before[i].text) {
      // Building a long paragraph again reuses its spans.
      if (changed.length > 0 && runs.length >= MIN_REUSE) return
      changed.push({ index: i, offset })
    }

    offset += run.text.length
  }

  if (changed.length === 0) return previous

  const string = previous.string.mutableCopy()
  let words = previous.words

  for (const { index, offset } of changed) {
    const run = runs[index]

    string.replaceCharactersInRangeWithString(offset, before[index].text.length, run.text)
    before[index] = { text: run.text, style: before[index].style }

    words = words && isWord(run, index)
  }

  return { ...previous, string, words, framesetter: null }
}

function advance(string, offset, length) {
  const part = string.attributedSubstringFromRange(offset, length)
  const setter = exports.framesetter(part)
  return setter.suggestFrameSizeWithConstraints(0, 0, null, Infinity, Infinity).result.width
}

function wrap({ runs, string }, width) {
  let lines = 1
  let used = 0
  let offset = 0

  for (const word of runs) {
    const length = word.text.length

    if (word.width === undefined) {
      word.width = advance(string, offset, length)
      word.start = word.text[0] === ' ' ? advance(string, offset + 1, length - 1) : word.width
    }

    // Leave close breaks and words that need splitting to Core Text.
    if (word.width >= width || Math.abs(width - used - word.width) <= BREAK_TOLERANCE) return 0

    used += word.width

    if (used > width) {
      lines++
      used = word.start
    }

    offset += length
  }

  return lines
}

exports.measureParagraph = function measureParagraph(layout, width, exact, height) {
  if (exact && width > 0 && layout.words) {
    const lines = wrap(layout, width)
    if (lines) return { width, lines }
  }

  if (!layout.framesetter) layout.framesetter = exports.framesetter(layout.string)
  return exports.measure(layout.framesetter, width, exact ? height : 0, layout.string)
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
