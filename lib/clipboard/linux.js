const GDKDisplay = require('bare-gtk/display')

const TEXT = 'text/plain'

function clipboard() {
  return GDKDisplay.getDefault().getClipboard()
}

// GDK fails to read a clipboard that holds no text.
exports.getString = function getString() {
  const board = clipboard()

  if (!board.formats.containMimeType(TEXT)) return Promise.resolve('')

  return board.readTextAsync(null).then((text) => (text === null ? '' : text))
}

exports.setString = function setString(content) {
  clipboard().setText(content)
}

// Checking formats avoids waiting on the application that owns the clipboard.
exports.hasString = function hasString() {
  return Promise.resolve(clipboard().formats.containMimeType(TEXT))
}
