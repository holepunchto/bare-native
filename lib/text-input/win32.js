const WinUICanvas = require('bare-win-ui/canvas')
const WinUIFindNextElementOptions = require('bare-win-ui/find-next-element-options')
const WinUIFocusManager = require('bare-win-ui/focus-manager')
const WinUIInputScope = require('bare-win-ui/input-scope')
const WinUIInputScopeName = require('bare-win-ui/input-scope-name')
const WinUIPasswordBox = require('bare-win-ui/password-box')
const WinUISolidColorBrush = require('bare-win-ui/solid-color-brush')
const WinUITextBox = require('bare-win-ui/text-box')
const {
  FocusNavigationDirection,
  FocusState,
  InputScopeNameValue,
  PasswordRevealMode,
  TextAlignment,
  TextWrapping,
  VerticalAlignment,
  VirtualKey
} = require('bare-win-ui/enums')
const { constants } = require('bare-yoga')

const NativeTextInputNode = require('../text-input-node')
const Paint = require('../paint/win32')
const style = require('../style')

// A `PasswordBox` has no text alignment, and its text host ignores content
// alignment, so secure fields cannot be aligned.
const ALIGNMENT = {
  left: TextAlignment.Left,
  center: TextAlignment.Center,
  right: TextAlignment.Right,
  justify: TextAlignment.Justify,
  natural: TextAlignment.Start
}

// WinUI has no return key or capitalisation hints.
const SCOPE = {
  default: InputScopeNameValue.Default,
  'number-pad': InputScopeNameValue.Digits,
  'decimal-pad': InputScopeNameValue.Number,
  numeric: InputScopeNameValue.Number,
  'email-address': InputScopeNameValue.EmailSmtpAddress,
  'phone-pad': InputScopeNameValue.TelephoneNumber,
  url: InputScopeNameValue.Url
}

function bytes(value) {
  const { red, green, blue, alpha } = style.color(value)

  return {
    a: Math.round(alpha * 255),
    r: Math.round(red * 255),
    g: Math.round(green * 255),
    b: Math.round(blue * 255)
  }
}

// WinUI only reports the new text, so the edit is derived by diffing.
function replacement(before, after) {
  let start = 0

  const shortest = Math.min(before.length, after.length)

  while (start < shortest && before[start] === after[start]) start++

  let tail = 0

  while (
    tail < shortest - start &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  ) {
    tail++
  }

  return { text: after.slice(start, after.length - tail), start, end: before.length - tail }
}

function uniform(width) {
  return { left: width, top: width, right: width, bottom: width }
}

module.exports = class NativeTextInput extends NativeTextInputNode {
  constructor(opts) {
    super(opts)

    this._before = ''
    this._written = null
    this._border = 0

    if (this._secureTextEntry) {
      this._native = new WinUIPasswordBox()

      // Hide the reveal button, which no other platform has.
      this._native.passwordRevealMode = PasswordRevealMode.Hidden

      this._native.on('passwordChanged', this._changed.bind(this))
    } else {
      this._native = new WinUITextBox()

      this._native.acceptsReturn = this._multiline

      this._native.textWrapping = this._multiline ? TextWrapping.Wrap : TextWrapping.NoWrap

      this._native.on('textChanging', this._changing.bind(this))
      this._native.on('textChanged', this._changed.bind(this))
      this._native.on('selectionChanged', this._moved.bind(this))

      if (this._multiline === false) {
        this._native.on('keyDown', (args) => {
          if (args.key === VirtualKey.Enter) this._submitted()
        })
      }
    }

    this._native.on('loaded', this._realised.bind(this))

    this._native.on('gotFocus', this._focused.bind(this))
    this._native.on('lostFocus', this._blurred.bind(this))

    // Yoga owns the box, so clear the template's padding and minimum size. The
    // minimum is a theme resource, so it is overridden rather than set.
    this._native.padding = uniform(0)

    // Centre single line text and start multiline text at the top, as on the web.
    this._native.verticalContentAlignment = this._multiline
      ? VerticalAlignment.Top
      : VerticalAlignment.Center

    this._native.minWidth = 0
    this._native.minHeight = 0
    this._native.resources.insert('TextControlThemeMinWidth', 0)
    this._native.resources.insert('TextControlThemeMinHeight', 0)

    this._hinted()

    if (this._multiline === false) this._layout.measure = this._onmeasure.bind(this)
  }

  // Hide the clear button, which only WinUI has. It is only reachable once the
  // template is expanded, and a visual state animates its visibility, so its
  // width and opacity are zeroed instead.
  _realised() {
    if (this._secureTextEntry === false) {
      const clear = this._native.getTemplateChild('DeleteButton')

      if (clear !== null) {
        clear.width = 0
        clear.opacity = 0
      }
    }

    // Measurement depends on the template, so measure again now that it exists.
    this._remeasure()
  }

  // A control measures no larger than its set size, so the size and border are
  // cleared while measuring. They are restored here rather than at flush, since
  // a node whose layout is unchanged is never placed again.
  _onmeasure(width, widthMode, height, heightMode) {
    const available = widthMode === constants.MEASURE_MODE.UNDEFINED ? Infinity : width

    const box = { width: this._native.width, height: this._native.height }

    this._native.width = NaN
    this._native.height = NaN
    this._native.borderThickness = uniform(0)

    const { width: measured, height: line } = this._native.measure(available, Infinity).desiredSize

    this._native.width = box.width
    this._native.height = box.height
    this._native.borderThickness = uniform(this._border)

    return { width: available === Infinity ? measured : width, height: line }
  }

  _changing() {
    const after = this._read()
    const { text, start, end } = replacement(this._before, after)

    this._before = after

    this._typed(text, start, end)
  }

  // `TextChanged` fires after the write returns, outside the fence, so writes
  // from code are recognised by the text they left behind.
  _changed() {
    const written = this._written

    this._written = null

    if (written !== null && this._read() === written) return

    super._changed()
  }

  _read() {
    return this._secureTextEntry ? this._native.password : this._native.text
  }

  _write(value) {
    this._before = value
    this._written = value

    if (this._secureTextEntry) this._native.password = value
    else this._native.text = value
  }

  _placed() {
    this._native.placeholderText = this._placeholder

    // A `PasswordBox` has no placeholder brush.
    if (this._secureTextEntry) return

    this._native.placeholderForeground =
      this._placeholderTextColor === null
        ? null
        : new WinUISolidColorBrush(bytes(this._placeholderTextColor))
  }

  _editing(editable) {
    if (this._secureTextEntry) this._native.isEnabled = editable
    else this._native.isReadOnly = editable === false
  }

  // A `PasswordBox` has no selection.
  _selected() {
    if (this._secureTextEntry) return { start: 0, end: 0 }

    const start = this._native.selectionStart

    return { start, end: start + this._native.selectionLength }
  }

  _select(start, end) {
    if (this._secureTextEntry) return

    this._native.selectionStart = start
    this._native.selectionLength = end - start
  }

  // WinUI draws focus as a thicker bottom border from a visual state, with no
  // way to turn it off. Overriding its theme resource would remove the border.
  _ringed(ring) {}

  _hinted() {
    if (this._secureTextEntry) return

    // The default scope is already set, so skip it.
    if (this._keyboardType !== 'default') {
      const scope = new WinUIInputScope()

      scope.names.append(new WinUIInputScopeName(SCOPE[this._keyboardType]))

      this._native.inputScope = scope
    }

    this._native.isSpellCheckEnabled = this._autoCorrect
  }

  _focus() {
    this._native.focus(FocusState.Programmatic)
  }

  // Focus cannot be cleared, so move it to the next element.
  _blur() {
    const options = new WinUIFindNextElementOptions()

    options.searchRoot = this._native.xamlRoot.content

    WinUIFocusManager.tryMoveFocus(FocusNavigationDirection.Next, options)
  }

  // Paint through control properties, since a child visual conflicts with the
  // template and crashes the window when XAML draws it. Shadows are therefore
  // unsupported.
  _paint(properties) {
    if ('textAlign' in properties && this._secureTextEntry === false) {
      this._native.textAlignment = ALIGNMENT[properties.textAlign]
    }

    for (const name in properties) {
      const value = properties[name]

      switch (name) {
        case 'backgroundColor':
          this._native.background = new WinUISolidColorBrush(bytes(value))
          break
        case 'borderColor':
          this._native.borderBrush = new WinUISolidColorBrush(bytes(value))
          break
        case 'borderWidth':
          this._border = value
          this._native.borderThickness = uniform(value)
          this._remeasure()
          break
        case 'borderRadius':
          this._native.cornerRadius = {
            topLeft: value,
            topRight: value,
            bottomRight: value,
            bottomLeft: value
          }
          break
        case 'opacity':
          this._native.opacity = value
          break
        case 'zIndex':
          WinUICanvas.setZIndex(this._native, value)
          break
      }
    }

    if ('transform' in properties) Paint.transform(this._native, properties)

    if (this._inherit(properties)) this._remeasure()
  }

  // A control pads its template content.
  _resized(width, height) {
    const { top, right, bottom, left } = this._padding

    this._native.padding = { left, top, right, bottom }
  }

  _destroy() {
    this._native.removeAllListeners()
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeTextInput }
    }
  }
}
