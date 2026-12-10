const GTKEntry = require('bare-gtk/entry')
const GTKEventControllerFocus = require('bare-gtk/event-controller-focus')
const GTKScrolledWindow = require('bare-gtk/scrolled-window')
const GTKTextView = require('bare-gtk/text-view')
const {
  InputHints,
  InputPurpose,
  Justification,
  PolicyType,
  WrapMode
} = require('bare-gtk/constants')
const { constants } = require('bare-yoga')

const NativeTextInputNode = require('../text-input-node')
const Paint = require('../paint/linux')
const { measure } = require('../text/pango')
const style = require('../style')

// An entry aligns by a fraction and a text view by a justification.
const ALIGNMENT = {
  left: [0, Justification.LEFT],
  center: [0.5, Justification.CENTER],
  right: [1, Justification.RIGHT],
  justify: [0, Justification.FILL],
  natural: [0, Justification.LEFT]
}

const PURPOSE = {
  default: InputPurpose.FREE_FORM,
  'number-pad': InputPurpose.DIGITS,
  'decimal-pad': InputPurpose.NUMBER,
  numeric: InputPurpose.NUMBER,
  'email-address': InputPurpose.EMAIL,
  'phone-pad': InputPurpose.PHONE,
  url: InputPurpose.URL
}

const CAPITALIZE = {
  none: InputHints.LOWERCASE,
  sentences: InputHints.UPPERCASE_SENTENCES,
  words: InputHints.UPPERCASE_WORDS,
  characters: InputHints.UPPERCASE_CHARS
}

const DEFAULT_FONT_SIZE = 14

function rgba({ red, green, blue, alpha }) {
  return `rgba(${Math.round(red * 255)}, ${Math.round(green * 255)}, ${Math.round(blue * 255)}, ${alpha})`
}

// A `GtkTextView` keeps its text in a buffer, so changes are reported by a
// different object than the placed widget.
module.exports = class NativeTextInput extends NativeTextInputNode {
  constructor(opts) {
    super(opts)

    this._listeners = []

    if (this._multiline) {
      this._text = new GTKTextView()
      this._text.wrapMode = WrapMode.WORD_CHAR

      this._buffer = this._text.buffer

      // A text view needs a scrolled window for scrollbars and wheel scrolling.
      this._native = new GTKScrolledWindow()

      this._native.hscrollbarPolicy = PolicyType.NEVER
      this._native.vscrollbarPolicy = PolicyType.AUTOMATIC
      this._native.child = this._text

      this._listen(this._buffer, {
        changed: this._changed.bind(this),
        'notify::cursorPosition': this._moved.bind(this),
        insertText: (location, text) => this._typed(text, location, location),
        deleteRange: (start, end) => this._typed('', start, end)
      })
    } else {
      this._text = this._native = new GTKEntry()

      this._buffer = null

      this._listen(this._text, {
        changed: this._changed.bind(this),
        'notify::cursorPosition': this._moved.bind(this),
        activate: () => this._submitted(),
        insertText: (text, length, position) => this._typed(text, position, position),
        deleteText: (start, end) => this._typed('', start, end)
      })

      this._text.visibility = this._secureTextEntry === false
    }

    // GTK only reports focus changes through a controller. It is created up
    // front since an input always reports focus.
    this._focusing = new GTKEventControllerFocus()

    this._listen(this._focusing, {
      enter: this._focused.bind(this),
      leave: this._blurred.bind(this)
    })

    this._text.addController(this._focusing)

    this._pad = 0

    this._painter = new Paint(this._native)

    // For a single line entry the painted box and the text are the same widget.
    this._styling = this._multiline ? new Paint(this._text) : this._painter

    this._metrics = { family: null, size: DEFAULT_FONT_SIZE }

    this._restyle()
    this._ringed(true)

    this._hinted()

    if (this._multiline === false) this._layout.measure = this._onmeasure.bind(this)
  }

  // An object is kept while it is listened to, so the listeners are removed
  // when the input is destroyed.
  _listen(target, listeners) {
    for (const [name, listener] of Object.entries(listeners)) {
      target.on(name, listener)

      this._listeners.push([target, name, listener])
    }
  }

  _onmeasure(width, widthMode, height, heightMode) {
    const available = widthMode === constants.MEASURE_MODE.UNDEFINED ? Infinity : width

    const measured = measure('M', this._metrics, available)

    return { width: available === Infinity ? measured.width : width, height: measured.height }
  }

  _read() {
    return this._multiline ? this._buffer.text : this._text.text
  }

  _write(value) {
    if (this._multiline) this._buffer.text = value
    else this._text.text = value
  }

  // A `GtkTextView` has no placeholder.
  _placed() {
    if (this._multiline) return

    this._text.placeholderText = this._placeholder

    const color = this._placeholderTextColor

    // Themes dim the placeholder, which would dim a colour given for it too.
    this._painter.placeholder({
      color: color === null ? null : rgba(style.color(color)),
      opacity: color === null ? null : 1
    })
  }

  _editing(editable) {
    this._text.editable = editable
  }

  // GTK gives the caret as both bounds while nothing is selected.
  _selected() {
    if (this._multiline) {
      const { start, end } = this._buffer.getSelectionBounds()

      return { start, end }
    }

    const { startPos, endPos } = this._text.getSelectionBounds()

    return { start: startPos, end: endPos }
  }

  // The caret goes to the end of the range, as it does for an entry.
  _select(start, end) {
    if (this._multiline) this._buffer.selectRange(end, start)
    else this._text.selectRegion(start, end)
  }

  // Themes show entry focus through the border, which this style replaces, so
  // the ring is drawn as an outline, which does not affect layout.
  _ringed(ring) {
    this._painter.focus({
      outline: ring ? '2px solid @theme_selected_bg_color' : null,
      'outline-offset': ring ? '-2px' : null
    })
  }

  _hinted() {
    this._text.inputPurpose = this._secureTextEntry
      ? InputPurpose.PASSWORD
      : PURPOSE[this._keyboardType]

    let hints = CAPITALIZE[this._autoCapitalize]

    hints |= this._autoCorrect ? InputHints.SPELLCHECK : InputHints.NO_SPELLCHECK

    this._text.inputHints = hints
  }

  _focus() {
    if (this._multiline) this._text.grabFocus()
    else this._text.grabFocusWithoutSelecting()
  }

  _blur() {
    const root = this._text.root

    if (root !== null) root.focusWidget = null
  }

  _paint(properties) {
    this._painter.apply(properties)

    if ('textAlign' in properties) {
      const [alignment, justification] = ALIGNMENT[properties.textAlign]

      if (this._multiline) this._text.justification = justification
      else this._text.xalign = alignment
    }

    if (this._inherit(properties)) {
      this._metrics = {
        family: this._own.fontFamily === undefined ? null : this._own.fontFamily,
        size: this._own.fontSize === undefined ? DEFAULT_FONT_SIZE : this._own.fontSize
      }

      this._restyle()

      this._remeasure()
    }
  }

  // Font and colour are declared on the painter's CSS class. A stylesheet will
  // not take a Pango font string, so the font is split into CSS properties.
  _restyle() {
    const { fontFamily, fontWeight, fontStyle, color } = this._own

    const declarations = {
      // Yoga owns padding, border and size, so override the theme's.
      padding: this._pad,
      border: 0,
      'min-width': 0,
      'min-height': 0,
      'font-family': fontFamily === undefined ? null : fontFamily,
      'font-size': `${this._metrics.size}px`,
      'font-weight': style.weight(fontWeight) || 400,
      'font-style': style.italic(fontStyle) ? 'italic' : 'normal',
      color: color === undefined ? null : rgba(style.color(color))
    }

    this._styling.declare(declarations)
  }

  // GTK pads through the painter's stylesheet. An entry centres its line while
  // a text view starts at the top, as on the web.
  _resized(width, height) {
    const { top, right, bottom, left } = this._padding

    this._pad = `${top}px ${right}px ${bottom}px ${left}px`

    this._restyle()
  }

  _destroy() {
    for (const [target, name, listener] of this._listeners) target.off(name, listener)

    if (this._styling !== this._painter) this._styling.destroy()

    this._painter.destroy()
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeTextInput }
    }
  }
}
