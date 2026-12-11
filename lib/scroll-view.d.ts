import NativeNode = require('./node')
import NativeStyleSheet = require('./style-sheet')
import NativeView = require('./view')

/** A scrollable viewport whose children take their natural size along its axis. */
interface NativeScrollView extends NativeNode<NativeScrollView.Events> {
  readonly horizontal: boolean

  /** The box that scrolls and contains the children. */
  readonly content: NativeView

  /** The style of the box that scrolls. */
  get contentStyle(): NativeStyleSheet.ViewStyle | null
  set contentStyle(value: NativeStyleSheet.StyleProp<NativeStyleSheet.ViewStyle>)

  /** `flexShrink` and `flexDirection` are set by the axis. */
  get style(): NativeStyleSheet.ViewStyle | null
  set style(value: NativeStyleSheet.StyleProp<NativeStyleSheet.ViewStyle>)

  /**
   * Where the view starts and its offset is measured from along its axis. Defaults to `'start'`.
   * At `'end'`, the offset is the distance from the end of the content, and content shorter than
   * the viewport sits at its end unless `contentStyle` sets its minimum length or `justifyContent`.
   *
   * At either origin, a view at offset zero stays there as its content changes. Scrolled away, it
   * keeps what it shows in place, as CSS scroll anchoring does.
   */
  get scrollOrigin(): NativeScrollView.ScrollOrigin
  set scrollOrigin(value: NativeScrollView.ScrollOrigin | null)

  /** Setting it scrolls, clamped to the content. */
  get contentOffset(): NativeNode.Point
  set contentOffset(value: Partial<NativeNode.Point>)
}

declare class NativeScrollView {
  /** The axis cannot be changed after construction. */
  constructor(opts?: { horizontal?: boolean })
}

declare namespace NativeScrollView {
  export type ScrollOrigin = 'start' | 'end'

  export interface Events extends NativeNode.Events {
    scroll: [offset: NativeNode.Point]
  }
}

export = NativeScrollView
