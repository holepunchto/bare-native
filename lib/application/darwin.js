const os = require('bare-os')
const AppKitApplication = require('bare-app-kit/application')
const Menu = require('bare-app-kit/menu')
const MenuItem = require('bare-app-kit/menu-item')
const Event = require('bare-app-kit/event')

const application = AppKitApplication.sharedApplication

const { ModifierFlags } = Event

// Without a main menu macOS has no Quit item and no Edit menu, which is what
// makes Command-C and Command-V work in text inputs. The executable of an app
// is named after it.
application.mainMenu = mainMenu(basename(os.execPath()))

// Closing the last window quits the app, unless whatever started it answered
// first, as a test harness that closes windows between cases does.
if (application.shouldTerminateAfterLastWindowClosed === null) {
  application.shouldTerminateAfterLastWindowClosed = () => true
}

exports.release = function release() {}

exports.window = function window() {}

exports.intercept = function intercept(onquit) {
  application.shouldTerminate =
    onquit === null
      ? null
      : () => {
          onquit()

          return AppKitApplication.TerminateReply.TerminateCancel
        }
}

function mainMenu(name) {
  const menu = new Menu()

  menu.addItem(submenu(name, [command(`Quit ${name}`, 'q', 'terminate:')]))

  menu.addItem(
    submenu('Edit', [
      command('Undo', 'z', 'undo:'),
      command('Redo', 'z', 'redo:', ModifierFlags.Command | ModifierFlags.Shift),
      MenuItem.separatorItem(),
      command('Cut', 'x', 'cut:'),
      command('Copy', 'c', 'copy:'),
      command('Paste', 'v', 'paste:'),
      command('Select All', 'a', 'selectAll:')
    ])
  )

  return menu
}

function submenu(title, items) {
  const item = new MenuItem(title)
  const menu = new Menu(title)

  for (const child of items) menu.addItem(child)

  item.submenu = menu

  return item
}

function command(title, keyEquivalent, selector, modifiers) {
  const item = new MenuItem(title, selector, keyEquivalent)

  if (modifiers !== undefined) item.keyEquivalentModifierMask = modifiers

  return item
}

function basename(path) {
  return path.substring(path.lastIndexOf('/') + 1)
}
