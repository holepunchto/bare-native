const WinUIContentDialog = require('bare-win-ui/content-dialog')
const { ContentDialogButton, ContentDialogResult } = require('bare-win-ui/enums')

// Fill the close button first, matching the order XAML draws buttons in.
function place(dialog, buttons) {
  const last = buttons.length - 1

  dialog.primaryButtonText = buttons[last].text

  if (buttons.length > 1) dialog.closeButtonText = buttons[0].text
  if (buttons.length > 2) dialog.secondaryButtonText = buttons[1].text

  dialog.defaultButton = ContentDialogButton.Primary
}

exports.alert = async function alert(window, title, message, buttons) {
  const dialog = new WinUIContentDialog()

  dialog.title = title

  if (message !== null) dialog.content = message

  dialog.xamlRoot = window.contentView._native.xamlRoot

  place(dialog, buttons)

  const result = await dialog.showAsync()

  if (result === ContentDialogResult.Primary) return buttons.length - 1
  if (result === ContentDialogResult.Secondary) return 1

  // The close button and a dismissal both report no result.
  return 0
}
