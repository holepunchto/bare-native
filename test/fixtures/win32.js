const user32 = require('bare-user32')
const { Win32Interop } = require('bare-win-ui')
const { afterAnimationFrame } = require('../helpers')

const {
  GA_ROOT,
  SM_XVIRTUALSCREEN,
  SM_YVIRTUALSCREEN,
  SM_CXVIRTUALSCREEN,
  SM_CYVIRTUALSCREEN,
  INPUT_MOUSE,
  MOUSEEVENTF_MOVE,
  MOUSEEVENTF_LEFTDOWN,
  MOUSEEVENTF_LEFTUP,
  MOUSEEVENTF_ABSOLUTE,
  MOUSEEVENTF_VIRTUALDESK
} = user32.constants

exports.application = null

// Click the close button of the window, as the user would. The press and the
// release go together, as the system tracks the button until the release.
exports.requestClose = async function requestClose(window) {
  const { appWindow } = window.native
  const hwnd = Win32Interop.getWindowFromWindowId(appWindow.id)
  const { x, y } = closeButton(appWindow)

  for (let frames = 0; !reaches(hwnd, x, y); frames++) {
    if (frames === 60) throw new Error('The close button is covered')

    user32.setForegroundWindow(hwnd)

    await afterAnimationFrame()
  }

  const at = normalize(x, y)

  const sent = user32.sendInput([
    {
      type: INPUT_MOUSE,
      mi: { ...at, flags: MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK }
    },
    { type: INPUT_MOUSE, mi: { flags: MOUSEEVENTF_LEFTDOWN } },
    { type: INPUT_MOUSE, mi: { flags: MOUSEEVENTF_LEFTUP } }
  ])

  if (sent !== 3) throw new Error('Input was blocked')

  await afterAnimationFrame()
}

// The title bar is what the window has above its client area, and its sides
// and bottom have borders of the same width, which may be invisible. The close
// button is at the right end of the title bar, and as wide as it is high.
function closeButton(appWindow) {
  const { x, y } = appWindow.position
  const { width, height } = appWindow.size
  const client = appWindow.clientSize

  const border = (width - client.width) / 2
  const titleBar = height - client.height - border

  return {
    x: Math.round(x + width - border - titleBar / 2),
    y: Math.round(y + titleBar / 2)
  }
}

function reaches(hwnd, x, y) {
  const top = user32.windowFromPoint(x, y)

  return top !== null && user32.getAncestor(top, GA_ROOT) === hwnd
}

// Absolute input is given in units of 1/65536 of the virtual screen.
function normalize(x, y) {
  const left = user32.getSystemMetrics(SM_XVIRTUALSCREEN)
  const top = user32.getSystemMetrics(SM_YVIRTUALSCREEN)
  const width = user32.getSystemMetrics(SM_CXVIRTUALSCREEN)
  const height = user32.getSystemMetrics(SM_CYVIRTUALSCREEN)

  return {
    dx: Math.round(((x - left + 0.5) * 65536) / width),
    dy: Math.round(((y - top + 0.5) * 65536) / height)
  }
}
