const UIKitAlertAction = require('bare-ui-kit/alert-action')
const UIKitAlertController = require('bare-ui-kit/alert-controller')

const { Style } = UIKitAlertAction

const STYLES = {
  default: Style.Default,
  cancel: Style.Cancel,
  destructive: Style.Destructive
}

exports.alert = function alert(window, title, message, buttons) {
  const { promise, resolve } = Promise.withResolvers()

  const controller = UIKitAlertController.alertControllerWithTitle(
    title,
    message,
    UIKitAlertController.Style.Alert
  )

  buttons.forEach((button, index) => {
    controller.addAction(
      UIKitAlertAction.actionWithTitle(button.text, STYLES[button.style], () => resolve(index))
    )
  })

  window.native.rootViewController.presentViewController(controller, true)

  return promise
}
