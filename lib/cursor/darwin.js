const AppKitCursor = require('bare-app-kit/cursor')
const AppKitTrackingArea = require('bare-app-kit/tracking-area')
const AppKitView = require('bare-app-kit/view')

const SHAPES = {
  default: 'arrowCursor',
  pointer: 'pointingHandCursor',
  text: 'IBeamCursor',
  crosshair: 'crosshairCursor',
  'not-allowed': 'operationNotAllowedCursor',
  'ew-resize': 'resizeLeftRightCursor',
  'ns-resize': 'resizeUpDownCursor'
}

// AppKit sends cursor updates to the owner of a tracking area. The owner is a
// view of its own, as only a plain view reports them and the view with the
// cursor may be a control. `IN_VISIBLE_RECT` keeps the area in sync with the
// view, so resizes need no handling.
module.exports = exports = class AppleCursor {
  constructor(view) {
    this._view = view
    this._area = null
    this._cursor = null
  }

  set(value) {
    const shape = SHAPES[value]

    if (shape === undefined) {
      if (this._area !== null) {
        this._view.removeTrackingArea(this._area)

        this._area = null
      }

      this._cursor = null

      return
    }

    this._cursor = AppKitCursor[shape]

    if (this._area !== null) return

    const owner = new AppKitView()

    owner.on('cursorUpdate', () => this._cursor.set())

    this._area = new AppKitTrackingArea(
      0,
      0,
      0,
      0,
      AppKitTrackingArea.Options.CursorUpdate |
        AppKitTrackingArea.Options.ActiveInKeyWindow |
        AppKitTrackingArea.Options.InVisibleRect,
      owner,
      null
    )

    this._view.addTrackingArea(this._area)
  }
}
