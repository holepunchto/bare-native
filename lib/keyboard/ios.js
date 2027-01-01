exports.show = function show(window) {}

exports.dismiss = function dismiss(window) {
  window.contentView._native.endEditing(true)
}
