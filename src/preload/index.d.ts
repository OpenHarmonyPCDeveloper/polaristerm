import type { TerminalApi } from './index'

declare global {
  interface Window {
    terminal: TerminalApi
  }
}

export {}
