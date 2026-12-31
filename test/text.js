const { test } = require('bare-tap')
const { Text, TextFragment } = require('..')
const { view } = require('./helpers')

const PARAGRAPH = 'The quick brown fox jumps over the lazy dog. '.repeat(6)

test('a text measures its content', (t) => {
  const text = new Text('Hello')
  const root = view({ alignItems: 'flex-start' }, [text])

  t.teardown(() => root.destroy())

  root.layout(400, 400)

  const { width, height } = text.measure()

  t.ok(width > 0, 'a width')
  t.ok(height > 0, 'and a height')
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

test('repeated fragments wrap like plain text after an edit', (t) => {
  const text = new Text()
  const plain = new Text()
  const root = view({}, [text])
  const reference = view({}, [plain])
  const group = new TextFragment()

  t.teardown(() => root.destroy())
  t.teardown(() => reference.destroy())

  for (let i = 0; i < 96; i++) group.appendChild(new TextFragment(i === 0 ? 'go' : ' go'))

  text.appendChild(group)

  const words = group.children

  function check(width) {
    plain.text = words.map((word) => word.text).join('')
    root.layout(width, 2000)
    reference.layout(width, 2000)
    t.strictEqual(text.measure().height, plain.measure().height)
  }

  check(160)
  words[17].text = ' something'
  check(160)
  check(80)
  words[0].text = '🌍'
  words[18].text = ' different'
  check(160)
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

test('fragments with the same font keep their own text and spacing', (t) => {
  const text = new Text('Hello ')
  const first = new TextFragment('🌍')
  const last = new TextFragment(' there')
  const root = view({ alignItems: 'flex-start' }, [text])

  t.teardown(() => root.destroy())

  text.appendChild(first)
  text.appendChild(last)
  root.layout(400, 400)

  const width = text.measure().width

  last.style = { letterSpacing: 4 }
  root.layout(400, 400)
  t.ok(text.measure().width > width)

  last.style = {}
  first.text = 'everyone'
  root.layout(400, 400)
  t.ok(text.measure().width > width)

  first.text = '🌍'
  root.layout(400, 400)
  t.strictEqual(text.measure().width, width)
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
