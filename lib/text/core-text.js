const CoreGraphicsPath = require('bare-core-graphics/path')
const CoreTextFramesetter = require('bare-core-text/framesetter')

// Measures text with Core Text rather than the control, which keeps the
// result identical on both Apple platforms.
exports.measure = function measure(framesetter, width) {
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
