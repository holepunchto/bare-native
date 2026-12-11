// WinUI has no request to quit, only to close each window, and closing the
// last one that is shown is what the user means by quitting. A window is only
// held weakly and listened to while something listens to quit, so that the app
// alone decides how long a window it lets go of lives.
const windows = new Set()
const watched = new Map()

let onquit = null

exports.release = function release() {}

exports.window = function window(native) {
  windows.add(new WeakRef(native))

  if (onquit !== null) watch(native.appWindow)
}

exports.intercept = function intercept(fn) {
  onquit = fn

  if (fn === null) {
    for (const appWindow of [...watched.keys()]) unwatch(appWindow)
  } else {
    for (const native of live()) watch(native.appWindow)
  }
}

function watch(appWindow) {
  if (appWindow === null || watched.has(appWindow)) return

  const onclosing = (args) => {
    if (shown(appWindow)) return

    args.cancel = true

    onquit()
  }

  const ondestroying = () => unwatch(appWindow)

  watched.set(appWindow, { onclosing, ondestroying })

  appWindow.on('closing', onclosing)
  appWindow.on('destroying', ondestroying)
}

function unwatch(appWindow) {
  const { onclosing, ondestroying } = watched.get(appWindow)

  watched.delete(appWindow)

  appWindow.off('closing', onclosing)
  appWindow.off('destroying', ondestroying)
}

function* live() {
  for (const ref of windows) {
    const native = ref.deref()

    if (native === undefined) windows.delete(ref)
    else yield native
  }
}

// A window that has closed has no app window.
function shown(closing) {
  for (const native of live()) {
    const { appWindow } = native

    if (appWindow !== null && appWindow !== closing && appWindow.isVisible) return true
  }

  return false
}
