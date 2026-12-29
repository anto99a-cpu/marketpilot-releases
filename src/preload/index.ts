import { contextBridge, ipcRenderer } from 'electron'
import { CHANNELS } from '../shared/api.ts'
const allowed = new Set<string>(CHANNELS)
const events = new Set(['browser:tabs', 'data:changed', 'update:state'])
contextBridge.exposeInMainWorld('mp', {
  invoke: (channel: string, ...args: unknown[]) => (allowed.has(channel) ? ipcRenderer.invoke(channel, ...args) : Promise.reject(new Error('Canal refusé'))),
  on: (event: string, cb: (payload: unknown) => void) => {
    if (!events.has(event)) return () => undefined
    const h = (_e: unknown, p: unknown) => cb(p)
    ipcRenderer.on(event, h)
    return () => { ipcRenderer.removeListener(event, h) }
  }
})
