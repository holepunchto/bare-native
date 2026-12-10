const CoreGraphicsMutablePath = require('bare-core-graphics/mutable-path')

const rounded = require('../rounded')

module.exports = function path(width, height, radii) {
  const result = CoreGraphicsMutablePath.createMutable()

  for (const [operation, ...values] of rounded(width, height, radii)) {
    switch (operation) {
      case 'move':
        result.moveToPoint(null, ...values)
        break
      case 'line':
        result.addLineToPoint(null, ...values)
        break
      case 'curve': {
        const [x, y, x1, y1, x2, y2] = values

        result.addCurveToPoint(null, x1, y1, x2, y2, x, y)
        break
      }
      case 'close':
        result.closeSubpath()
        break
    }
  }

  return result
}
