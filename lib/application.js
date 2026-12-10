const EventEmitter = require('bare-events')

const platform = require('#application')

// The platform is only asked to hold back a quit while something listens, so
// that an app that does not listen quits as it always has.
class NativeApplication extends EventEmitter {
  constructor() {
    super()

    this.on('newListener', (name) => {
      if (name === 'quit' && this.listenerCount('quit') === 0) {
        platform.intercept(() => this.emit('quit'))
      }
    })

    this.on('removeListener', (name) => {
      if (name === 'quit' && this.listenerCount('quit') === 0) platform.intercept(null)
    })
  }
}

module.exports = new NativeApplication()
