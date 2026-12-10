exports.dismiss = function dismiss(window) {
  window.contentView._native.endEditing(true)
}
