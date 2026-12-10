const GTKGestureDrag = require('bare-gtk/gesture-drag')
const { EventSequenceState, InputSource } = require('bare-gtk/constants')

// GTK has no delivery mask, so a drag gesture controller is added with the
// first listener and removed with the last. `GtkEventControllerMotion` is not
// used as it reports hover rather than gestures.
const EVENTS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']

module.exports = function pointer(node, native) {
  let drag = null
  let enabled = true
  let startX = 0
  let startY = 0
  let lastX = 0
  let lastY = 0

  function read(x, y) {
    const device = drag.getCurrentEventDevice()

    return {
      x,
      y,
      button: 0,
      pointerId: 0,
      pointerType: device !== null && device.source === InputSource.TOUCHSCREEN ? 'touch' : 'mouse'
    }
  }

  function moved(offsetX, offsetY) {
    return read(startX + offsetX, startY + offsetY)
  }

  function listeners() {
    return EVENTS.reduce((total, name) => total + node.listenerCount(name), 0)
  }

  const handlers = {
    dragBegin(x, y) {
      // Claiming the sequence keeps the press from reaching listening ancestors.
      drag.setState(EventSequenceState.CLAIMED)

      startX = lastX = x
      startY = lastY = y

      node.emit('pointerdown', read(x, y))
    },

    // GTK reports a motion at the same point whenever the layout under the pointer
    // changes, which would loop with a listener that moves something.
    dragUpdate(offsetX, offsetY) {
      const x = startX + offsetX
      const y = startY + offsetY

      if (x === lastX && y === lastY) return

      lastX = x
      lastY = y

      node.emit('pointermove', read(x, y))
    },

    dragEnd(offsetX, offsetY) {
      node.emit('pointerup', moved(offsetX, offsetY))
    },

    // A cancelled gesture carries no point.
    cancel() {
      node.emit('pointercancel', read(0, 0))
    }
  }

  function added(name) {
    if (EVENTS.includes(name) === false || drag !== null || enabled === false) return

    attach()
  }

  // Called after removal, so the count excludes the removed listener.
  function removed(name) {
    if (EVENTS.includes(name) === false || listeners() > 0) return

    detach()
  }

  node._observers.push({ added, removed })

  function attach() {
    drag = new GTKGestureDrag()

    for (const [name, handler] of Object.entries(handlers)) drag.on(name, handler)

    native.addController(drag)
  }

  // A gesture is kept while it is listened to, which would keep the node too.
  function detach() {
    if (drag === null) return

    native.removeController(drag)

    for (const [name, handler] of Object.entries(handlers)) drag.off(name, handler)

    drag = null
  }

  return function (enable) {
    if (enable === enabled) return

    enabled = enable

    if (enabled === false) detach()
    else if (listeners() > 0) attach()
  }
}
