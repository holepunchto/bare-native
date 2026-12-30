const AppKitView = require('bare-app-kit/view')

exports.application = require('bare-app-kit/application')

exports.countFlips = function countFlips(t) {
  const { _isflipped } = AppKitView.prototype
  let count = 0

  AppKitView.prototype._isflipped = function () {
    count++

    return _isflipped.call(this)
  }

  t.teardown(() => {
    AppKitView.prototype._isflipped = _isflipped
  })

  return () => count
}
