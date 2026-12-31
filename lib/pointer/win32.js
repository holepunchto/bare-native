const { PointerDeviceType } = require('bare-win-ui/enums')

const TYPES = {
  [PointerDeviceType.Touch]: 'touch',
  [PointerDeviceType.Pen]: 'pen'
}

const EVENTS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']

module.exports = function (node, native) {
  const pressed = new Map()

  const press = (args) => report('pointerdown', args)
  const release = (args) => report('pointerup', args)
  const cancel = (args) => report('pointercancel', args)
  const move = (args) => report('pointermove', args)

  function report(name, args) {
    const { pointer } = args
    const { pointerId } = pointer

    // XAML can cancel a pointer before this view has seen a press.
    if (name === 'pointerdown') pressed.set(pointerId, null)
    if (name === 'pointerup') pressed.delete(pointerId)
    if (name === 'pointercancel' && !pressed.delete(pointerId)) return

    if (node.listenerCount(name) === 0) return
    if (name === 'pointermove' && (!pointer.isInContact || !pressed.has(pointerId))) return

    const { position } = args.getCurrentPoint(native)
    const { x, y } = position

    if (name === 'pointermove' || name === 'pointerdown') {
      const last = pressed.get(pointerId)

      // XAML reports a stationary move when another element captures the press.
      if (last !== null && x === last.x && y === last.y) return

      pressed.set(pointerId, position)

      if (name === 'pointerdown') native.capturePointer(pointer)
    } else native.releasePointerCaptures()

    const pointerType = TYPES[pointer.pointerDeviceType] || 'mouse'

    node.emit(name, { x, y, button: 0, pointerId, pointerType })

    args.handled = true
  }

  function listening() {
    return EVENTS.some((name) => node.listenerCount(name) > 0)
  }

  function added(name) {
    if (!EVENTS.includes(name) || node.listenerCount(name) > 0) return

    if (name === 'pointermove') native.on('pointerMoved', move)
    if (listening()) return

    native.on('pointerPressed', press)
    native.on('pointerReleased', release)
    native.on('pointerCanceled', cancel)
  }

  function removed(name) {
    if (!EVENTS.includes(name) || node.listenerCount(name) > 0) return

    if (name === 'pointermove') native.off('pointerMoved', move)
    if (listening()) return

    native.off('pointerPressed', press)
    native.off('pointerReleased', release)
    native.off('pointerCanceled', cancel)

    pressed.clear()
  }

  node._observers.push({ added, removed })
}
