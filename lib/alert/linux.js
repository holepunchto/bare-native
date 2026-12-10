const GTKMessageDialog = require('bare-gtk/message-dialog')
const { ButtonsType, DialogFlags, MessageType } = require('bare-gtk/constants')

// GTK has no per-button style, so a destructive button makes the dialog a warning.
function type(buttons) {
  return buttons.some((button) => button.style === 'destructive')
    ? MessageType.WARNING
    : MessageType.QUESTION
}

exports.alert = function alert(window, title, message, buttons) {
  const { promise, resolve } = Promise.withResolvers()

  // The buttons are added one at a time, as that is the only way to label them.
  const dialog = new GTKMessageDialog(
    window.native,
    DialogFlags.MODAL,
    type(buttons),
    ButtonsType.NONE,
    title
  )

  if (message !== null) dialog.secondaryText = message

  // GTK reserves negative responses, which it reports for a dialog closed another way.
  buttons.forEach((button, index) => dialog.addButton(button.text, index))

  dialog.on('response', (response) => {
    resolve(response < 0 ? 0 : response)

    dialog.destroy()
  })

  dialog.visible = true

  return promise
}
