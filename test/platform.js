const { test } = require('bare-tap')
const { Appearance, Application, Clipboard, Keyboard, TextInput } = require('..')
const { afterAnimationFrame, mount, view } = require('./helpers')
const fixture = require('#fixture')

// Android applies a declared scheme at most once per run.
test(
  'a declared color scheme is the one read back',
  { skip: Bare.platform === 'android' },
  async (t) => {
    await mount(t, view({ flex: 1 }))

    t.teardown(() => Appearance.setColorScheme(null))

    Appearance.setColorScheme('dark')

    await afterAnimationFrame()

    t.strictEqual(Appearance.getColorScheme(), 'dark')

    Appearance.setColorScheme('light')

    await afterAnimationFrame()

    t.strictEqual(Appearance.getColorScheme(), 'light')
  }
)

test('no keyboard covers a window nobody is typing in', async (t) => {
  await mount(t, view({ flex: 1 }))

  t.strictEqual(Keyboard.height, 0)
  t.strictEqual(Keyboard.isVisible(), false)
  t.doesNotThrow(() => Keyboard.show(), 'showing it without an editor is harmless')
  t.doesNotThrow(() => Keyboard.dismiss(), 'and dismissing it is harmless')
})

test(
  'showing the keyboard again preserves input focus',
  { skip: Bare.platform !== 'android' },
  async (t) => {
    const input = new TextInput()
    await mount(t, view({ flex: 1 }, [input]))

    t.teardown(() => Keyboard.dismiss())

    const events = []

    input.on('focus', () => events.push('focus'))
    input.on('blur', () => events.push('blur'))

    input.focus()

    await afterAnimationFrame()

    if (!Keyboard.isVisible()) Keyboard.show()

    for (let i = 0; i < 180 && !Keyboard.isVisible(); i++) await afterAnimationFrame()

    t.strictEqual(Keyboard.isVisible(), true, 'visible before dismissing')

    Keyboard.dismiss()

    for (let i = 0; i < 90 && Keyboard.isVisible(); i++) await afterAnimationFrame()

    t.strictEqual(Keyboard.isVisible(), false)

    Keyboard.show()

    for (let i = 0; i < 90 && !Keyboard.isVisible(); i++) await afterAnimationFrame()

    t.strictEqual(Keyboard.isVisible(), true, 'visible after showing again')
    t.deepStrictEqual(events, ['focus'])
  }
)

// Reading what another app copied raises a paste prompt on iOS.
test('text written to the clipboard is read back', async (t) => {
  await mount(t, view({ flex: 1 }))

  if (Bare.platform !== 'ios') {
    const before = await Clipboard.getString()

    t.teardown(() => Clipboard.setString(before))
  }

  Clipboard.setString('bare-native')

  t.strictEqual(await Clipboard.hasString(), true)
  t.strictEqual(await Clipboard.getString(), 'bare-native')
})

test('macOS has a main menu to quit and edit with', { skip: Bare.platform !== 'darwin' }, (t) => {
  const application = fixture.application.sharedApplication

  const [app, edit] = application.mainMenu.itemArray.map((item) => item.submenu.itemArray)

  t.ok(
    app.some((item) => item.keyEquivalent === 'q'),
    'with Command-Q to quit'
  )

  const keys = Object.fromEntries(edit.map((item) => [item.title, item.keyEquivalent]))

  t.deepStrictEqual(
    [keys.Cut, keys.Copy, keys.Paste, keys['Select All']],
    ['x', 'c', 'v', 'a'],
    'and an Edit menu that text inputs take commands from'
  )
})

test(
  'a request to quit is left to the app while it listens',
  { skip: Bare.platform !== 'darwin' },
  async (t) => {
    const application = fixture.application.sharedApplication

    const quit = new Promise((resolve) => Application.once('quit', resolve))

    application.terminate()

    await quit

    t.pass('and the app is still running')
  }
)

// Every other window is hidden by now, so this one is the last.
test(
  'closing the last window is left to the app while it listens',
  { skip: Bare.platform !== 'win32' },
  async (t) => {
    const window = await mount(t, view({ flex: 1 }))

    let quit = false

    const onquit = () => {
      quit = true
    }

    Application.on('quit', onquit)

    t.teardown(() => Application.off('quit', onquit))

    await fixture.requestClose(window)

    t.ok(quit, 'asked to quit')
    t.ok(window.native.appWindow.isVisible, 'and the window stays open')
  }
)
