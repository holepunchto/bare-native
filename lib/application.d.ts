import EventEmitter from 'bare-events'

/** The running app. */
interface NativeApplication extends EventEmitter<NativeApplication.Events> {}

declare const NativeApplication: NativeApplication

declare namespace NativeApplication {
  export interface Events {
    /**
     * The user asked to quit, such as with Command-Q on macOS or by closing the last window. While
     * this has listeners the app keeps running, and on Windows that window stays open, so that it
     * can finish what it is doing, such as closing its storage, and then quit with `Bare.exit()`. On
     * iOS and Android the user cannot ask an app to quit this way, so it is never emitted.
     */
    quit: []
  }
}

export = NativeApplication
