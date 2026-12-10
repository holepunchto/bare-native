const forward = require('../events')

// `mouseDragged` rather than `mouseMoved`, as AppKit delivers it to the view
// the press started in without a tracking area.
module.exports = function pointer(node, native) {
  function mouse(event) {
    const { x, y } = event.locationInWindow
    const point = native.convertPointFromView(x, y, null)

    return {
      x: point.x,
      y: point.y,
      button: event.buttonNumber,
      pointerId: 0,
      pointerType: 'mouse'
    }
  }

  return forward(node, native, {
    pointerdown: ['mouseDown', mouse],
    pointerup: ['mouseUp', mouse],
    pointermove: ['mouseDragged', mouse]
  })
}
