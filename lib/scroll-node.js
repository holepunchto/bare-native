const { constants } = require('bare-yoga')

const NativeNode = require('./node')
const NativeView = require('#view')
const style = require('./style')

const { FLEX_DIRECTION } = constants

// The content is a node of its own, so children are appended to the box that
// scrolls.
module.exports = exports = class NativeScrollNode extends NativeNode {
  // Android scrolls one axis per class, so the axis is fixed at construction.
  constructor(opts = {}) {
    super()

    const { horizontal = false } = opts

    this._horizontal = horizontal
    this._origin = 'start'

    // The range the offset was last measured against, as the toolkit may only
    // learn of a new one after the layout pass.
    this._extent = { width: 0, height: 0 }
    this._held = null
    this._seen = 0

    this._native = this._create(horizontal)

    // Yoga does not shrink flex items by default, so the viewport would grow to
    // fit its content and nothing would scroll.
    this._layout.flexShrink = 1

    this._content = new NativeView()

    // The base implementation, as the public one is redirected to the content.
    NativeNode.prototype.insertChild.call(this, this._content, 0)

    this._direct()
  }

  get horizontal() {
    return this._horizontal
  }

  get content() {
    return this._content
  }

  get contentStyle() {
    return this._content.style
  }

  set contentStyle(value) {
    this._content.style = value

    const flat = this._content.style

    if (flat === undefined || 'flexDirection' in flat === false) this._direct()

    if (this._origin === 'end') this._align()
  }

  get scrollOrigin() {
    return this._origin
  }

  set scrollOrigin(value) {
    if (value === null || value === undefined) value = 'start'

    if (value !== 'start' && value !== 'end') {
      throw new TypeError(`Unknown scroll origin '${value}'`)
    }

    if (value === this._origin) return

    // The view stays where it is, and only the offset is measured anew.
    this._origin = value
    this._extent = this._scrollable()

    this._align()
    this._relayout()
  }

  // Short content sits at the origin, as in CSS, unless the content style says
  // otherwise.
  _align() {
    const flat = this._content.style || {}
    const end = this._origin === 'end'
    const length = this._horizontal ? 'minWidth' : 'minHeight'
    const align = {}

    if (length in flat === false) align[length] = end ? '100%' : undefined
    if ('justifyContent' in flat === false) align.justifyContent = end ? 'flex-end' : undefined

    style.apply(this._content._layout, align, {}, style.PAINT, this.env)
  }

  _direct() {
    const direction = this._horizontal ? FLEX_DIRECTION.ROW : FLEX_DIRECTION.COLUMN

    this._layout.flexDirection = direction
    this._content._layout.flexDirection = direction
  }

  get style() {
    return super.style
  }

  set style(value) {
    super.style = value

    this._layout.flexShrink = 1

    this._direct()
  }

  get children() {
    return this._content.children
  }

  appendChild(child) {
    return this._content.appendChild(child)
  }

  insertChild(child, index) {
    return this._content.insertChild(child, index)
  }

  insertBefore(child, reference) {
    return this._content.insertBefore(child, reference)
  }

  removeChild(child) {
    return this._content.removeChild(child)
  }

  get contentOffset() {
    const offset = this._scrolled()

    if (this._origin === 'start') return offset

    const { width, height } = this._extent

    return this._horizontal
      ? { x: width - offset.x, y: offset.y }
      : { x: offset.x, y: height - offset.y }
  }

  // Clamped here, as Android stops at the end of its content while UIKit and
  // AppKit accept any offset.
  set contentOffset({ x = 0, y = 0 }) {
    if (this._origin === 'start') {
      const { width, height } = this._scrollable()

      return this._scroll(bounded(x, width), bounded(y, height))
    }

    const { width, height } = this._extent

    x = bounded(x, width)
    y = bounded(y, height)

    if (this._horizontal) this._scroll(width - x, y)
    else this._scroll(x, height - y)
  }

  // As CSS scroll anchoring, the node nearest the origin that is shown keeps its
  // place on screen. It is chosen before the layout pass, from the boxes as they
  // were last written, as the toolkit may also clamp the offset on the way.
  _kept() {
    const offset = this._held === null ? this.contentOffset : this._held

    if (this._along(offset) <= 0) return { offset, anchor: null, edge: 0 }

    const low = this._fromStart(offset)
    const high = low + this._length(this._frame())

    const chosen = select(this._content, this._at(this._content), low, high, this)

    if (chosen === null || this._suppressed(chosen.node)) return { offset, anchor: null, edge: 0 }

    return { offset, anchor: chosen.node, edge: this._edge(chosen, low, high) }
  }

  // Applied by the layout pass once the new layout is written.
  _keep({ offset, anchor, edge }) {
    this._extent = this._scrollable()
    this._held = null
    this._seen = NativeNode._restyles

    if (anchor !== null && this._contains(anchor)) offset = this._anchored(offset, anchor, edge)

    if (same(this.contentOffset, offset)) return

    this.contentOffset = offset

    if (!same(this.contentOffset, offset)) this._held = offset
  }

  // The offset that puts the edge of the anchor on the origin side back where it
  // was in the viewport.
  _anchored(offset, anchor, edge) {
    const start = this._at(anchor)
    const stop = start + this._length(anchor._frame())
    const length = this._length(this._frame())

    const main =
      this._origin === 'start' ? start - edge : this._length(this._extent) - (stop + edge - length)

    return this._horizontal ? { x: main, y: offset.y } : { x: offset.x, y: main }
  }

  // The offset along the axis from the start, whatever the origin.
  _fromStart(offset) {
    const main = this._along(offset)

    return this._origin === 'start' ? main : this._length(this._extent) - main
  }

  _edge({ start, stop }, low, high) {
    return this._origin === 'start' ? start - low : high - stop
  }

  // Where a node starts along the axis, in the box of the scroll view.
  _at(node) {
    let at = 0

    while (node !== this) {
      at += this._along(node._frame())
      node = node._parent
    }

    return at
  }

  // CSS suppresses anchoring when a style on the way to the anchor changes, as a
  // placeholder resized to stand in for other content would otherwise be kept
  // in place instead of what it stands in for.
  _suppressed(node) {
    while (node !== this._content) {
      if (node._restyled > this._seen) return true

      node = node._parent
    }

    return false
  }

  _contains(node) {
    while (node !== null && node !== this) node = node._parent

    return node === this
  }

  _along(point) {
    return this._horizontal ? point.x : point.y
  }

  _length(size) {
    return this._horizontal ? size.width : size.height
  }

  // For a toolkit that clamps a scroll to the size the content had on its own
  // last layout pass, which comes after ours.
  _relaid() {
    const held = this._held

    this._held = null

    if (held !== null) this.contentOffset = held
  }

  _scrollable() {
    const viewport = this._layout.layout
    const content = this._content._layout.layout

    return {
      width: overrun(content.width, viewport.width),
      height: overrun(content.height, viewport.height)
    }
  }

  _create(horizontal) {
    throw new Error(`${this.constructor.name} does not implement _create`)
  }

  _scrolled() {
    throw new Error(`${this.constructor.name} does not implement _scrolled`)
  }

  _scroll(x, y) {
    throw new Error(`${this.constructor.name} does not implement _scroll`)
  }
}

// `NaN` before the first layout compares false and so yields zero.
function overrun(content, viewport) {
  const by = content - viewport

  return by > 0 ? by : 0
}

// The deepest node that is shown, nearest the origin, as in CSS. Of the
// children shown, the one nearest the origin is taken if it is shown whole, and
// otherwise searched for one that is. Before its first layout a node has no
// frame and so is not shown.
function select(parent, at, low, high, view) {
  const end = view._origin === 'end'

  let best = null

  for (const node of parent._children) {
    if (excluded(node)) continue

    const start = at + view._along(node._frame())
    const stop = start + view._length(node._frame())

    if (!(stop > low && start < high)) continue

    if (best === null || (end ? stop > best.stop : start < best.start)) {
      best = { node, start, stop }
    }
  }

  if (best === null || (best.start >= low && best.stop <= high)) return best

  // A scroll view inside moves its content by an offset of its own.
  if (best.node._scrolled() !== null) return best

  return select(best.node, best.start, low, high, view) || best
}

// As CSS leaves out what is not rendered, and what is placed beside another
// node rather than in the flow.
function excluded(node) {
  return node._anchor !== null || (node._style !== null && node._style.display === 'none')
}

function same(a, b) {
  return a.x === b.x && a.y === b.y
}

function bounded(value, max) {
  return value < 0 ? 0 : value > max ? max : value
}
