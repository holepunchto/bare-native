const NDKAlertDialog = require('bare-ndk/alert-dialog')
const NDKDialogInterface = require('bare-ndk/dialog-interface')

const { BUTTON_POSITIVE, BUTTON_NEUTRAL } = NDKDialogInterface

exports.alert = function alert(window, title, message, buttons) {
  const { promise, resolve } = Promise.withResolvers()

  const last = buttons.length - 1

  const builder = new NDKAlertDialog.Builder().setTitle(title).setPositiveButton(buttons[last].text)

  if (message !== null) builder.setMessage(message)

  // Fill the negative slot first, matching the order Android draws buttons in.
  if (buttons.length > 1) builder.setNegativeButton(buttons[0].text)
  if (buttons.length > 2) builder.setNeutralButton(buttons[1].text)

  const dialog = builder.create()

  dialog.on('click', (which) => {
    if (which === BUTTON_POSITIVE) return resolve(last)
    if (which === BUTTON_NEUTRAL) return resolve(1)

    resolve(0)
  })

  // Dismissing with the back gesture counts as pressing the first button.
  dialog.on('cancel', () => resolve(0))

  dialog.show()

  return promise
}
