const WinUIInputSystemCursor = require('bare-win-ui/input-system-cursor')
const { InputSystemCursorShape } = require('bare-win-ui/enums')

const SHAPES = {
  default: InputSystemCursorShape.Arrow,
  pointer: InputSystemCursorShape.Hand,
  text: InputSystemCursorShape.IBeam,
  crosshair: InputSystemCursorShape.Cross,
  'not-allowed': InputSystemCursorShape.UniversalNo,
  'ew-resize': InputSystemCursorShape.SizeWestEast,
  'ns-resize': InputSystemCursorShape.SizeNorthSouth
}

// `ProtectedCursor` is protected only by XAML convention, which the ABI does not enforce.
module.exports = exports = class WindowsCursor {
  constructor(element) {
    this._element = element
  }

  set(value) {
    const shape = SHAPES[value]

    this._element.protectedCursor =
      shape === undefined ? null : WinUIInputSystemCursor.create(shape)
  }
}
