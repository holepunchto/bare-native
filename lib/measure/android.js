const { dp } = require('../metrics/android')

// Android only reports window coordinates, so the root's position is
// subtracted.
exports.locate = function locate(node, root) {
  const [x, y] = node.native.getLocationInWindow()
  const [rootX, rootY] = root.native.getLocationInWindow()

  return { x: dp(x - rootX), y: dp(y - rootY) }
}
