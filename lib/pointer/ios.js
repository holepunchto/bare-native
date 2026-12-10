const forward = require('../events')

// UIKit keeps one touch for each finger while it is down but gives it no
// number, so touches are numbered as they are first seen. A touch is held until
// it ends, so that its wrapper, and with it its number, stays the same.
const ids = new Map()

let next = 1

module.exports = function pointer(node, native) {
  function read(last) {
    return (changed) =>
      changed.map((touch) => {
        let pointerId = ids.get(touch)

        if (pointerId === undefined) ids.set(touch, (pointerId = next++))

        if (last) ids.delete(touch)

        const { x, y } = touch.locationInView(native)

        return { x, y, button: 0, pointerId, pointerType: 'touch' }
      })
  }

  return forward(node, native, {
    pointerdown: ['touchesBegan', read(false)],
    pointermove: ['touchesMoved', read(false)],
    pointerup: ['touchesEnded', read(true)],
    pointercancel: ['touchesCancelled', read(true)]
  })
}
