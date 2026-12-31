const { test } = require('bare-tap')
const { Text, TextFragment } = require('..')
const { view } = require('./helpers')

const PARAGRAPH = 'The quick brown fox jumps over the lazy dog. '.repeat(6)

// A character outside the basic plane, so it takes two UTF-16 code units.
const SEEDLING = '\u{1F331}'

function width(root, text) {
  root.layout(400, 400)

  return text.measure().width
}

// Enough repeated words for the Apple platforms to count the lines themselves
// rather than ask Core Text. `heights` lays the fragments and the same text in
// one piece out at a width, and returns the height of each.
function repeated(t) {
  const text = new Text()
  const plain = new Text()
  const roots = [view({}, [text]), view({}, [plain])]

  t.teardown(() => roots.forEach((root) => root.destroy()))

  for (let i = 0; i < 96; i++) text.appendChild(new TextFragment(i === 0 ? 'go' : ' go'))

  const words = text.children

  function heights(width) {
    plain.text = words.map((word) => word.text).join('')

    for (const root of roots) root.layout(width, 2000)

    return [text.measure().height, plain.measure().height]
  }

  return { words, heights }
}

// Three runs that share a font.
function greeting(t) {
  const text = new Text('Hello ')
  const first = new TextFragment(SEEDLING)
  const last = new TextFragment(' there')
  const root = view({ alignItems: 'flex-start' }, [text])

  t.teardown(() => root.destroy())

  text.appendChild(first)
  text.appendChild(last)

  return { text, first, last, root }
}

test('a text measures its content', (t) => {
  const text = new Text('Hello')
  const root = view({ alignItems: 'flex-start' }, [text])

  t.teardown(() => root.destroy())

  root.layout(400, 400)

  const { width, height } = text.measure()

  t.ok(width > 0, 'a width')
  t.ok(height > 0, 'and a height')
})

test('fragments edited together measure like a text built that way', (t) => {
  const { text, first, last, root } = greeting(t)
  const built = new Text('Hello big and wide world')
  const other = view({ alignItems: 'flex-start' }, [built])

  t.teardown(() => other.destroy())

  root.layout(400, 400)

  first.text = 'big and wide'
  last.text = ' world'

  t.strictEqual(width(root, text), width(other, built))
})

test('a batch returns what its callback returns', (t) => {
  const text = new Text()

  t.teardown(() => text.destroy())

  t.strictEqual(
    text.batch(() => 'value'),
    'value'
  )
})

test('a batch applies its changes when it ends', (t) => {
  const text = new Text('Hello')
  const root = view({ alignItems: 'flex-start' }, [text])

  t.teardown(() => root.destroy())

  const before = width(root, text)

  text.batch(() => {
    text.appendChild(new TextFragment(' there'))
    text.appendChild(new TextFragment(' everyone'))
  })

  t.ok(width(root, text) > before)
})

test('a nested batch waits for the outermost one', (t) => {
  t.plan(2)

  const text = new Text('Hello')
  const root = view({ alignItems: 'flex-start' }, [text])

  t.teardown(() => root.destroy())

  const before = width(root, text)

  text.batch(() => {
    text.batch(() => {
      text.text = 'Hello there everyone'
    })

    t.strictEqual(width(root, text), before, 'not applied by the inner batch')
  })

  t.ok(width(root, text) > before, 'applied by the outer batch')
})

test('a batch applies its changes when its callback throws', (t) => {
  const text = new Text('Hello')
  const root = view({ alignItems: 'flex-start' }, [text])

  t.teardown(() => root.destroy())

  const before = width(root, text)

  t.throws(() => {
    text.batch(() => {
      text.text = 'Hello there everyone'

      throw new Error('stop')
    })
  }, /stop/)

  t.ok(width(root, text) > before)
})

test('a batch can destroy its text', (t) => {
  const text = new Text()

  t.doesNotThrow(() => {
    text.batch(() => {
      text.text = 'discarded'
      text.destroy()
    })
  })
})

test('a paragraph is built once for all changes before a layout', (t) => {
  const text = new Text()
  const first = new TextFragment('a')
  const root = view({ alignItems: 'flex-start' }, [text])

  t.teardown(() => root.destroy())

  let reads = 0

  first.style = {
    get fontSize() {
      reads++
      return 16
    }
  }

  text.appendChild(first)
  reads = 0
  root.layout(400, 400)

  const once = reads
  const before = text.measure().width

  t.ok(once > 0)

  reads = 0

  for (let i = 0; i < 10; i++) text.appendChild(new TextFragment('b'))

  first.text = 'aa'
  text.style = { fontWeight: 'bold' }

  t.strictEqual(reads, 0, 'not before the layout')

  root.layout(400, 400)

  t.strictEqual(reads, once)
  t.ok(text.measure().width > before)

  root.layout(400, 400)

  t.strictEqual(reads, once, 'and not again')
})

test('a text of a fixed size takes its changes', (t) => {
  const text = new Text()
  const fragment = new TextFragment('a')
  const root = view({}, [text])

  t.teardown(() => root.destroy())

  let reads = 0

  fragment.style = {
    get fontSize() {
      reads++
      return 16
    }
  }

  text.style = { width: 100, height: 40 }
  text.appendChild(fragment)
  root.layout(400, 400)

  t.ok(reads > 0)

  reads = 0
  fragment.text = 'b'
  root.layout(400, 400)

  t.ok(reads > 0)
})

test('a layout in a batch leaves its changes out', (t) => {
  const text = new Text('Hello')
  const root = view({ alignItems: 'flex-start' }, [text])

  t.teardown(() => root.destroy())

  const before = text.batch(() => {
    const before = width(root, text)

    text.text = 'Hello there everyone'

    // Another width, so the text is measured again.
    root.layout(300, 400)

    t.strictEqual(text.measure().width, before)

    return before
  })

  t.ok(before > 0, 'what came before the batch is in')
  t.ok(width(root, text) > before)
})

test('a longer string is wider', (t) => {
  const short = new Text('Hi')
  const long = new Text('Hi there, how are you')
  const root = view({ alignItems: 'flex-start' }, [short, long])

  t.teardown(() => root.destroy())

  root.layout(1000, 400)

  t.ok(long.measure().width > short.measure().width)
})

test('a text wraps to the width it is given', (t) => {
  const text = new Text(PARAGRAPH)
  const root = view({}, [text])

  t.teardown(() => root.destroy())

  root.layout(1000, 1000)

  const wide = text.measure().height

  root.layout(150, 1000)

  const narrow = text.measure()

  t.ok(narrow.height > wide, 'taller when narrower')
  t.ok(narrow.width <= 150, 'and no wider than its box')
})

test('repeated fragments wrap like plain text', (t) => {
  const { heights } = repeated(t)

  const [fragments, plain] = heights(160)

  t.strictEqual(fragments, plain)
})

test('repeated fragments wrap like plain text in a narrow box', (t) => {
  const { heights } = repeated(t)

  const [fragments, plain] = heights(80)

  t.strictEqual(fragments, plain)
})

test('repeated fragments wrap like plain text after an edit', (t) => {
  const { words, heights } = repeated(t)

  heights(160)

  words[17].text = ' something'

  const [fragments, plain] = heights(160)

  t.strictEqual(fragments, plain)
})

test('repeated fragments wrap like plain text when one is not a word', (t) => {
  const { words, heights } = repeated(t)

  heights(160)

  words[0].text = SEEDLING

  const [fragments, plain] = heights(160)

  t.strictEqual(fragments, plain)
})

test('a fixed width still counts lines beyond the available height', (t) => {
  const text = new Text(PARAGRAPH)
  const root = view({}, [text])

  t.teardown(() => root.destroy())

  root.layout(150, 1000)
  const height = text.measure().height

  root.layout(150, 40)
  t.ok(height > 40)
  t.strictEqual(text.measure().height, height)
})

test('a line limit caps the height', (t) => {
  const free = new Text(PARAGRAPH)
  const capped = new Text(PARAGRAPH)

  capped.numberOfLines = 1

  const root = view({}, [free, capped])

  t.teardown(() => root.destroy())

  root.layout(150, 1000)

  t.ok(capped.measure().height < free.measure().height)
  t.strictEqual(capped.numberOfLines, 1)
})

test('a fragment after an emoji measures at its own font size', (t) => {
  const text = new Text(SEEDLING)
  const label = new TextFragment('Grow')
  const root = view({ alignItems: 'flex-start' }, [text])

  t.teardown(() => root.destroy())

  text.style = { fontSize: 12 }
  label.style = { fontSize: 30 }
  text.appendChild(label)
  root.layout(400, 400)

  const large = text.measure()

  label.style = { fontSize: 12 }
  root.layout(400, 400)

  const small = text.measure()

  t.ok(small.width < large.width, 'narrower')
  t.ok(small.height < large.height, 'and shorter')
})

test('editing the text before a fragment measures like a text built that way', (t) => {
  const edited = new Text(SEEDLING)
  const built = new Text(SEEDLING + SEEDLING)

  // Each text has its own root, as a node is rounded to the pixel grid by where
  // it lands.
  const roots = [edited, built].map((text) => view({ alignItems: 'flex-start' }, [text]))

  t.teardown(() => roots.forEach((root) => root.destroy()))

  for (const text of [edited, built]) {
    const label = new TextFragment('Grow')

    text.style = { fontSize: 12 }
    label.style = { fontSize: 30 }
    text.appendChild(label)
  }

  edited.text = SEEDLING + SEEDLING

  for (const root of roots) root.layout(400, 400)

  t.strictEqual(edited.measure().width, built.measure().width)
  t.strictEqual(edited.measure().height, built.measure().height)
})

test('a larger font measures larger', (t) => {
  const small = new Text('Hello')
  const large = new Text('Hello')

  small.style = { fontSize: 10 }
  large.style = { fontSize: 30 }

  const root = view({ alignItems: 'flex-start' }, [small, large])

  t.teardown(() => root.destroy())

  root.layout(400, 400)

  t.ok(large.measure().height > small.measure().height, 'taller')
  t.ok(large.measure().width > small.measure().width, 'and wider')
})

test('a fragment keeps its own letter spacing beside one with the same font', (t) => {
  const { text, last, root } = greeting(t)

  const before = width(root, text)

  last.style = { letterSpacing: 4 }

  t.ok(width(root, text) > before)
})

test('a fragment keeps its own text beside one with the same font', (t) => {
  const { text, first, root } = greeting(t)

  const before = width(root, text)

  first.text = 'everyone'

  t.ok(width(root, text) > before)
})

test('editing a fragment back measures as before', (t) => {
  const { text, first, root } = greeting(t)

  const before = width(root, text)

  first.text = 'everyone'
  width(root, text)

  first.text = SEEDLING

  t.strictEqual(width(root, text), before)
})

test('changing the text is measured on the next pass', (t) => {
  const text = new Text('a')
  const root = view({ alignItems: 'flex-start' }, [text])

  t.teardown(() => root.destroy())

  root.layout(400, 400)

  const before = text.measure().width

  text.text = 'a much longer string'

  root.layout(400, 400)

  t.ok(text.measure().width > before)
  t.strictEqual(text.text, 'a much longer string')
})

test('edits to a hidden fragment reach the paragraph when it is shown', (t) => {
  const text = new Text()
  const visible = new TextFragment('a')
  const group = new TextFragment('b')
  const child = new TextFragment('c')
  const root = view({ alignItems: 'flex-start' }, [text])

  t.teardown(() => root.destroy())

  let reads = 0

  visible.style = {
    get fontSize() {
      reads++
      return 16
    }
  }

  text.appendChild(visible)
  group.appendChild(child)
  text.appendChild(group)
  root.layout(400, 400)

  const width = text.measure().width

  group.hidden = true
  root.layout(400, 400)

  t.ok(text.measure().width < width)

  reads = 0
  group.text = 'the'
  child.text = ' new text'
  child.style = { fontSize: 20 }
  child.hidden = true
  child.hidden = false

  t.strictEqual(reads, 0)

  group.hidden = false
  root.layout(400, 400)

  t.ok(reads > 0)
  t.ok(text.measure().width > width)
})

test('moving a fragment into a hidden group rebuilds the paragraph once', (t) => {
  const text = new Text()
  const visible = new TextFragment('a')
  const fragment = new TextFragment('b')
  const group = new TextFragment()
  const root = view({ alignItems: 'flex-start' }, [text])

  t.teardown(() => root.destroy())

  let reads = 0

  visible.style = {
    get fontSize() {
      reads++
      return 16
    }
  }

  group.hidden = true

  text.appendChild(visible)
  text.appendChild(group)
  root.layout(400, 400)
  reads = 0
  text.appendChild(fragment)
  root.layout(400, 400)

  const once = reads

  t.ok(once > 0)

  reads = 0
  group.appendChild(fragment)
  root.layout(400, 400)

  t.strictEqual(reads, once, 'it leaves the paragraph')

  reads = 0
  text.appendChild(fragment)
  root.layout(400, 400)

  t.strictEqual(reads, once, 'it is back')
})

test('a nested fragment is measured as part of the text', (t) => {
  const plain = new Text('Hello')
  const nested = new Text('Hello')
  const fragment = new TextFragment(' world')

  nested.appendChild(fragment)

  const root = view({ alignItems: 'flex-start' }, [plain, nested])

  t.teardown(() => root.destroy())

  root.layout(400, 400)

  t.ok(nested.measure().width > plain.measure().width)
  t.strictEqual(nested.text, 'Hello', 'the text of the paragraph itself')
})

test('destroying a fragment does not restyle the runs being discarded', (t) => {
  const text = new Text('Hello')
  const group = new TextFragment()
  const first = new TextFragment(' there')
  const last = new TextFragment(' world')
  const root = view({ alignItems: 'flex-start' }, [text])

  t.teardown(() => root.destroy())

  let reads = 0

  last.style = {
    get fontSize() {
      reads++
      return 20
    }
  }

  group.appendChild(first)
  group.appendChild(last)
  text.appendChild(group)
  root.layout(400, 400)

  const width = text.measure().width

  reads = 0
  group.destroy()
  root.layout(400, 400)

  t.strictEqual(reads, 0)
  t.strictEqual(first.parent, null)
  t.strictEqual(last.parent, null)
  t.deepStrictEqual(text.children, [])
  t.ok(text.measure().width < width)
})

test('a text transform changes the drawing but not the text', (t) => {
  const text = new Text('shout')

  t.teardown(() => text.destroy())

  text.style = { textTransform: 'uppercase' }

  t.strictEqual(text.text, 'shout')
})

test('moving a fragment only rebuilds the final paragraph', (t) => {
  const text = new Text()
  const a = new TextFragment('a')
  const b = new TextFragment('b')
  const c = new TextFragment('c')
  const root = view({ alignItems: 'flex-start' }, [text])

  t.teardown(() => root.destroy())

  let reads = 0

  a.style = {
    get fontSize() {
      reads++
      return 20
    }
  }

  const during = (change) => {
    root.layout(400, 400)
    reads = 0

    change()

    root.layout(400, 400)

    return reads
  }

  text.appendChild(a)
  text.appendChild(b)

  const once = during(() => text.appendChild(c))

  t.ok(once > 0)

  const still = during(() => {
    text.insertBefore(a, b)
    text.insertChild(b, 1)
    text.appendChild(c)
  })

  t.strictEqual(still, 0, 'already in place')

  t.strictEqual(
    during(() => text.insertBefore(b, a)),
    once,
    'no intermediate paragraph'
  )
  t.deepStrictEqual(text.children, [b, a, c])

  t.strictEqual(
    during(() => text.insertBefore(b, c)),
    once
  )
  t.deepStrictEqual(text.children, [a, b, c])
})

test('moving a fragment between groups detaches it from the previous group', (t) => {
  const left = new TextFragment()
  const right = new TextFragment()
  const a = new TextFragment('a')
  const b = new TextFragment('b')

  left.appendChild(a)
  right.appendChild(b)
  right.insertBefore(a, b)

  t.deepStrictEqual(left.children, [])
  t.deepStrictEqual(right.children, [a, b])
  t.strictEqual(a.parent, right)
})

test('moving a fragment between groups of a text rebuilds the paragraph once', (t) => {
  const text = new Text()
  const other = new Text()
  const left = new TextFragment()
  const right = new TextFragment()
  const a = new TextFragment('a')
  const b = new TextFragment('b')
  const root = view({ alignItems: 'flex-start' }, [text, other])

  t.teardown(() => root.destroy())

  let reads = 0

  b.style = {
    get fontSize() {
      reads++
      return 20
    }
  }

  text.appendChild(left)
  text.appendChild(right)
  right.appendChild(b)
  root.layout(400, 400)
  reads = 0
  left.appendChild(a)
  root.layout(400, 400)

  const once = reads

  t.ok(once > 0)

  reads = 0
  right.insertBefore(a, b)
  root.layout(400, 400)

  t.deepStrictEqual(left.children, [])
  t.deepStrictEqual(right.children, [a, b])
  t.strictEqual(reads, once, 'no intermediate paragraph')

  reads = 0
  other.appendChild(a)
  root.layout(400, 400)

  t.deepStrictEqual(right.children, [b])
  t.deepStrictEqual(other.children, [a])
  t.strictEqual(reads, once, 'the text it left is rebuilt')
})
