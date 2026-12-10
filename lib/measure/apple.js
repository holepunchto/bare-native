// Converted through layers because a web view on iOS is not a UIKit view,
// AppKit frames ignore layer transforms, and unflipped views have a bottom
// origin.
exports.locate = function locate(node, root) {
  const layer = node.native.layer

  const { x, y, width, height } = layer.bounds

  return layer.convertRectToLayer(x, y, width, height, root.native.layer)
}
