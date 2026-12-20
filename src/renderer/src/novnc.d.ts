declare module '@novnc/novnc/core/rfb.js' {
  export default class RFB {
    constructor(target: HTMLElement, url: string, options?: Record<string, unknown>)
    disconnect(): void
    sendCredentials(creds: { password: string }): void
    sendKey(keysym: number, code: string, down: boolean): void
    focus(): void
    clipboardPasteFrom(text: string): void
  }
}
