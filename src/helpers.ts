import { exec } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { networkInterfaces, homedir } from 'node:os'
import { join } from 'node:path'

export function localAddress(): string {
  for (const iface of Object.values(networkInterfaces())) {
    for (const net of iface ?? []) {
      if (net.family === 'IPv4' && !net.internal) return net.address
    }
  }
  return '127.0.0.1'
}

export function bytes(num: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  while (num >= 1024 && i < units.length - 1) {
    num /= 1024
    i++
  }
  return num.toFixed(1) + units[i]
}

export function openUrl(url: string): void {
  const cmd = process.platform === 'darwin'
    ? 'open'
    : process.platform === 'win32'
    ? 'start'
    : 'xdg-open'
  exec(`${cmd} "${url}"`)
}

export function loadRc(appName: string): Record<string, unknown> {
  const locations = [join(homedir(), `.${appName}rc`), `.${appName}rc`]
  for (const loc of locations) {
    if (existsSync(loc)) {
      try {
        return JSON.parse(readFileSync(loc, 'utf8')) as Record<string, unknown>
      } catch {
        // ignore malformed rc files
      }
    }
  }
  return {}
}
