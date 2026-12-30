const { test } = require('bare-tap')
const { ScrollView } = require('..')
const { countFlips } = require('#fixture')
const { afterAnimationFrame, mount, near, view } = require('./helpers')

// Taller than the window on every platform.
const ROWS = 40
const ROW = 50

function list() {
  const scroll = new ScrollView()

  scroll.style = { flex: 1 }

  for (let i = 0; i < ROWS; i++) scroll.appendChild(view({ height: ROW }))

  return scroll
}

test('a step asks JavaScript nothing about the views', { skip: !countFlips }, async (t) => {
  const asked = countFlips(t)
  const scroll = list()

  await mount(t, view({ flex: 1 }, [scroll]))

  scroll.contentOffset = { y: 100 }

  await afterAnimationFrame()

  t.strictEqual(scroll.contentOffset.y, 100)
  t.strictEqual(asked(), 0)
})

test('children are added to the content', (t) => {
  const scroll = list()

  t.teardown(() => scroll.destroy())

  t.strictEqual(scroll.children.length, ROWS)
  t.deepStrictEqual(scroll.content.children, scroll.children)
})

test('an offset before the first pass is zero', (t) => {
  const scroll = list()

  t.teardown(() => scroll.destroy())

  scroll.contentOffset = { y: 100 }

  t.strictEqual(scroll.contentOffset.y, 0)
})

test('the content takes its natural size along the axis', async (t) => {
  const scroll = list()

  const window = await mount(t, view({ flex: 1 }, [scroll]))

  near(t, scroll.measure().height, window.size.height, 'the viewport is its box')
  t.strictEqual(scroll.content.measure().height, ROWS * ROW, 'the content is all of its children')
})

test('an offset is clamped to what there is to scroll', async (t) => {
  const scroll = list()

  const window = await mount(t, view({ flex: 1 }, [scroll]))

  const end = ROWS * ROW - window.size.height

  scroll.contentOffset = { y: 100 }

  near(t, scroll.contentOffset.y, 100, 'inside the range')

  scroll.contentOffset = { y: 100000 }

  near(t, scroll.contentOffset.y, end, 'past the end')

  scroll.contentOffset = { y: -50 }

  t.strictEqual(scroll.contentOffset.y, 0, 'before the start')
})

test('the axis is settled when the view is made', (t) => {
  const scroll = new ScrollView({ horizontal: true })

  t.teardown(() => scroll.destroy())

  t.strictEqual(scroll.horizontal, true)
})

test('scrolling moves where the content lands in the window', async (t) => {
  const scroll = list()

  await mount(t, view({ flex: 1 }, [scroll]))

  const row = scroll.children[4]

  const before = row.measure().pageY

  scroll.contentOffset = { y: 100 }

  await afterAnimationFrame()

  near(t, row.measure().pageY, before - 100)
})

test('an anchored node follows what it is placed beside as it scrolls', async (t) => {
  const scroll = list()
  const box = view({ position: 'absolute', width: 20, height: 10 })
  const root = view({ flex: 1 }, [scroll, box])

  box.anchor = { to: scroll.children[4], side: 'bottom' }

  await mount(t, root)

  near(t, box.measure().y, ROW * 5)

  scroll.contentOffset = { y: ROW }

  await afterAnimationFrame()

  near(t, box.measure().y, ROW * 4)
})

test('an anchored node is hidden while what it is placed beside is scrolled away', async (t) => {
  const scroll = list()
  const box = view({ position: 'absolute', width: 20, height: 10 })
  const root = view({ flex: 1 }, [scroll, box])

  box.anchor = { to: scroll.children[4], side: 'bottom' }

  await mount(t, root)

  t.notOk(box._anchorHidden, 'shown while it is in view')

  scroll.contentOffset = { y: ROW * 6 }

  await afterAnimationFrame()

  t.ok(box._anchorHidden, 'hidden once it is not')

  scroll.contentOffset = { y: 0 }

  await afterAnimationFrame()

  t.notOk(box._anchorHidden, 'and shown again')
})

test('a view with its origin at the end starts there and stays there as its content grows', async (t) => {
  const scroll = list()

  scroll.scrollOrigin = 'end'

  const window = await mount(t, view({ flex: 1 }, [scroll]))

  const bottom = (row) => {
    const { pageY, height } = row.measure()

    return pageY + height
  }

  t.strictEqual(scroll.contentOffset.y, 0, 'at an offset of zero')
  near(t, bottom(scroll.children[ROWS - 1]), window.size.height, 'showing the last row')

  for (let i = 0; i < 3; i++) scroll.appendChild(view({ height: ROW }))

  await afterAnimationFrame()

  t.strictEqual(scroll.contentOffset.y, 0, 'still at an offset of zero')
  near(t, bottom(scroll.children[ROWS + 2]), window.size.height, 'showing the new last row')
})

test('a view scrolled away from its origin at the end keeps what it shows in place as content is added on either side', async (t) => {
  const scroll = list()

  scroll.scrollOrigin = 'end'

  await mount(t, view({ flex: 1 }, [scroll]))

  scroll.contentOffset = { y: 200 }

  await afterAnimationFrame()

  const row = scroll.children[ROWS - 8]
  const before = row.measure().pageY

  for (let i = 0; i < 3; i++) scroll.insertChild(view({ height: ROW }), 0)

  await afterAnimationFrame()

  near(t, row.measure().pageY, before, 'added at the start')

  for (let i = 0; i < 3; i++) scroll.appendChild(view({ height: ROW }))

  await afterAnimationFrame()

  near(t, row.measure().pageY, before, 'added at the end')
})

test('a view scrolled down keeps what it shows in place as content is added above', async (t) => {
  const scroll = list()

  await mount(t, view({ flex: 1 }, [scroll]))

  scroll.contentOffset = { y: 200 }

  await afterAnimationFrame()

  const row = scroll.children[8]
  const before = row.measure().pageY

  for (let i = 0; i < 3; i++) scroll.insertChild(view({ height: ROW }), 0)

  await afterAnimationFrame()

  near(t, row.measure().pageY, before)
})

test('a view at the top stays there as content is added above', async (t) => {
  const scroll = list()

  await mount(t, view({ flex: 1 }, [scroll]))

  const added = view({ height: ROW })

  scroll.insertChild(added, 0)

  await afterAnimationFrame()

  t.strictEqual(scroll.contentOffset.y, 0, 'at an offset of zero')
  near(t, added.measure().pageY, 0, 'showing what was added')
})

test('short content sits at the end of a view with its origin there', async (t) => {
  const scroll = new ScrollView()

  scroll.style = { flex: 1 }
  scroll.scrollOrigin = 'end'

  const row = view({ height: ROW })

  scroll.appendChild(row)

  const window = await mount(t, view({ flex: 1 }, [scroll]))

  const { pageY } = row.measure()

  near(t, pageY + ROW, window.size.height)
})
