const WinUICanvas = require('bare-win-ui/canvas')
const WinUIWebView2 = require('bare-win-ui/web-view2')

const NativeWebViewNode = require('../web-view-node')
const Paint = require('../paint/win32')

// A web view paints its own surface, so it sits inside an ordinary styled view.
module.exports = class NativeWebView extends NativeWebViewNode {
  constructor() {
    super()

    this._native = new WinUICanvas()

    this._painter = new Paint(this._native, { panel: true })

    this._webView = new WinUIWebView2()

    WinUICanvas.setLeft(this._webView, 0)
    WinUICanvas.setTop(this._webView, 0)

    this._native.children.insertAt(0, this._webView)

    // WebView2 enables dev tools by default, and its settings only exist once it
    // has started.
    this._started = this._webView.ensureCoreWebView2Async()

    this._started.then(() => this._inspect(this._inspectable)).catch(noop)
  }

  _resized(width, height) {
    this._painter.resize(width, height)

    this._webView.width = width
    this._webView.height = height
  }

  _paint(properties) {
    this._painter.apply(properties)
  }

  // A page that fails to load is not reported, as on the other platforms, and
  // here a load waits for the web view to start, so it fails later.
  _loadURL(url) {
    this._started.then(() => this._webView.coreWebView2.navigate(url)).catch(noop)
  }

  _loadHTML(html) {
    this._started.then(() => this._webView.coreWebView2.navigateToString(html)).catch(noop)
  }

  _inspect(enabled) {
    const core = this._webView.coreWebView2

    if (core !== null) core.settings.areDevToolsEnabled = enabled
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: NativeWebView }
    }
  }
}

function noop() {}
