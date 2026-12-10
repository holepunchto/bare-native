const GTKLabel = require('bare-gtk/label')
const PangoLayout = require('bare-gtk/layout')
const { Orientation, PangoWrapMode, SCALE } = require('bare-gtk/constants')

const CACHE_LIMIT = 4096

const MAX_WIDTH = Math.floor(0x7fffffff / SCALE)

const cache = new Map()

// A label that is never shown measures text in the font a real label draws
// with, as a standalone Pango context would pick a different font. A theme may
// pad a label, so its inset is measured too.
let probe = null
let inset = null

function context() {
  if (probe === null) {
    probe = new GTKLabel(null)
    probe.label = 'Mg'

    const layout = new PangoLayout(probe.getPangoContext())

    layout.text = 'Mg'

    const { width, height } = layout.getPixelSize()

    inset = {
      width: probe.measure(Orientation.HORIZONTAL, -1).natural - width,
      height: probe.measure(Orientation.VERTICAL, -1).natural - height
    }
  }

  return probe.getPangoContext()
}

function measured(layout, width) {
  layout.wrap = PangoWrapMode.WORD_CHAR
  layout.width =
    Number.isFinite(width) && width >= 0 && width < MAX_WIDTH ? Math.trunc(width * SCALE) : -1

  const size = layout.getPixelSize()

  return {
    width: size.width + inset.width,
    height: size.height + inset.height,
    lines: layout.getLineCount()
  }
}

// Measures `text` as a label would show it, wrapped at `width` pixels. A size
// of 0 means the default size.
exports.measure = function measure(text, style = {}, width = Infinity) {
  const { family = null, size = 0 } = style

  const key = `${family}\u0000${size}\u0000${width}\u0000${text}`

  let result = cache.get(key)

  if (result === undefined) {
    const ctx = context()
    const layout = new PangoLayout(ctx)

    layout.text = text

    if (family !== null || size > 0) {
      const font = ctx.fontDescription.copy()

      if (family !== null) font.family = family

      // Absolute, so the size is in device pixels and not scaled by the context
      // resolution. A label matches this with a CSS font size in px.
      if (size > 0) font.setAbsoluteSize(size * SCALE)

      layout.fontDescription = font
    }

    result = measured(layout, width)

    if (cache.size === CACHE_LIMIT) cache.delete(cache.keys().next().value)

    cache.set(key, result)
  }

  return result
}

// Measured from the same markup a label is given, so both use one font
// description. Not cached, because the markup carries its own style and there
// is nothing to share a cache on.
exports.measureMarkup = function measureMarkup(markup, width = Infinity) {
  const layout = new PangoLayout(context())

  layout.setMarkup(markup)

  return measured(layout, width)
}
