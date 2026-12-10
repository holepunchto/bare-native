const WinUIClipboard = require('bare-win-ui/clipboard')
const WinUIDataPackage = require('bare-win-ui/data-package')
const WinUIStandardDataFormats = require('bare-win-ui/standard-data-formats')
const { DataPackageOperation } = require('bare-win-ui/enums')

exports.getString = function getString() {
  const content = WinUIClipboard.getContent()

  if (!content.contains(WinUIStandardDataFormats.text)) return Promise.resolve('')

  return content.getTextAsync()
}

exports.setString = function setString(content) {
  const data = new WinUIDataPackage()

  data.requestedOperation = DataPackageOperation.Copy
  data.setText(content)

  WinUIClipboard.setContent(data)
}

exports.hasString = function hasString() {
  return Promise.resolve(WinUIClipboard.getContent().contains(WinUIStandardDataFormats.text))
}
