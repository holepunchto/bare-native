const style = require('./style')

const kind = Symbol.for('bare.native.text-fragment.kind')

module.exports = exports = class TextFragment {
  static get [kind]() {
    return 0 // Compatibility version
  }

  constructor(text = '') {
    this._parent = null
    this._owner = null
    this._children = []
    this._text = text
    this._style = null
    this._hidden = false
  }

  get [kind]() {
    return exports[kind]
  }

  get parent() {
    return this._parent
  }

  get children() {
    return this._children.slice()
  }

  get text() {
    return this._text
  }

  set text(value) {
    if (value === this._text) return

    this._text = value

    this._invalidate()
  }

  get style() {
    return this._style
  }

  set style(value) {
    value = Array.isArray(value) ? style.flatten(value) : value

    for (const name in value) {
      if (!style.RUN.has(name)) {
        throw new TypeError(`Unknown style property '${name}' on a text fragment`)
      }

      style.check(name, value[name])
    }

    this._style = value

    this._invalidate()
  }

  get hidden() {
    return this._hidden
  }

  set hidden(value) {
    if (value === this._hidden) return

    this._hidden = value

    if (this._parent !== null) this._parent._invalidate()
  }

  appendChild(child) {
    this.insertChild(child, length(this, child))
  }

  insertChild(child, index) {
    if (!exports.isTextFragment(child)) {
      throw new TypeError(`${this.constructor.name} can only contain text`)
    }

    if (child === this) throw new Error('A node cannot contain itself')

    if (index < 0 || index > length(this, child)) {
      throw new RangeError(`Index ${index} is out of range`)
    }

    if (child._parent === this) {
      if (this._children[index] === child) return

      this._children.splice(this._children.indexOf(child), 1)
    } else if (child._parent !== null) {
      const previous = child._parent

      previous._children.splice(previous._children.indexOf(child), 1)

      // A paragraph that holds both parents is rebuilt once, below.
      if (previous._owning() !== this._owning()) previous._invalidate()
    }

    this._children.splice(index, 0, child)
    child._parent = this

    this._invalidate()
  }

  insertBefore(child, reference) {
    if (reference === null) return this.appendChild(child)

    let index = this._children.indexOf(reference)

    if (index === -1) throw new Error('Reference is not a child of this node')
    if (child === reference) return

    if (child._parent === this && this._children.indexOf(child) < index) index--

    this.insertChild(child, index)
  }

  removeChild(child) {
    const index = this._children.indexOf(child)

    if (index === -1) return

    this._children.splice(index, 1)
    child._parent = null

    this._invalidate()
  }

  destroy() {
    if (this._parent !== null) this._parent.removeChild(this)

    while (this._children.length > 0) {
      const child = this._children[0]

      child.destroy()

      // Remove the child even if destroying it did not, or the loop never ends.
      const index = this._children.indexOf(child)

      if (index !== -1) this._children.splice(index, 1)
    }
  }

  // Each run carries its full style, since that is what every platform's
  // attributed text takes.
  _runs(inherited, out) {
    if (this._hidden) return out

    const resolved = this._style === null ? inherited : { ...inherited, ...this._style }

    if (this._text !== '') {
      out.push({ text: style.casing(this._text, resolved.textTransform), style: resolved })
    }

    for (const child of this._children) child._runs(resolved, out)

    return out
  }

  // The text this fragment is shown in, if any.
  _owning() {
    let fragment = this

    while (fragment._parent !== null && !fragment._hidden) fragment = fragment._parent

    return fragment._hidden ? null : fragment._owner
  }

  _invalidate() {
    const owner = this._owning()

    if (owner !== null) owner._apply()
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: exports },
      text: this._text,
      style: this._style
    }
  }
}

exports.isTextFragment = function isTextFragment(value) {
  return typeof value === 'object' && value !== null && value[kind] === exports[kind]
}

function length(parent, child) {
  return parent._children.length - (child._parent === parent ? 1 : 0)
}
