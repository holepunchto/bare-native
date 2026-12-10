const AppKitPasteboard = require('bare-app-kit/pasteboard')

const { Type } = AppKitPasteboard

function general() {
  return AppKitPasteboard.generalPasteboard
}

exports.getString = function getString() {
  const string = general().stringForType(Type.String)

  return Promise.resolve(string === null ? '' : string)
}

// Without clearing, previously declared types would remain alongside the string.
exports.setString = function setString(content) {
  const pasteboard = general()

  pasteboard.clearContents()
  pasteboard.setString(content, Type.String)
}

exports.hasString = function hasString() {
  return Promise.resolve(general().availableTypeFromArray([Type.String]) !== null)
}
