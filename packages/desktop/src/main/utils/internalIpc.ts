import { EventEmitter } from 'node:events'

// Keep main-process events off the renderer IPC transport.
const internal = new EventEmitter()

export function onInternalChannel<TArgs extends unknown[]>(
  channel: string,
  listener: (...args: TArgs) => void
): void {
  internal.on(channel, listener)
}

export const emitInternalChannel = (channel: string, ...args: unknown[]): boolean =>
  internal.emit(channel, ...args)
