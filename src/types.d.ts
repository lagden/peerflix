// Ambient declarations for npm packages without @types

declare module 'torrent-stream' {
  import { EventEmitter } from 'node:events'
  import { Readable } from 'node:stream'

  interface TorrentFile {
    name: string
    path: string
    length: number
    select(): void
    deselect(): void
    createReadStream(range?: { start: number; end: number }): Readable
  }

  interface Wire {
    peerAddress: string
    peerChoking: boolean
    downloaded: number
    downloadSpeed(): number
  }

  interface Swarm {
    wires: Wire[]
    downloaded: number
    uploaded: number
    queued: number
    pause(): void
    resume(): void
    downloadSpeed(): number
    uploadSpeed(): number
    on(event: string, listener: (...args: unknown[]) => void): void
    removeListener(event: string, listener: (...args: unknown[]) => void): void
  }

  interface TorrentInfo {
    name: string
    length: number
    pieces: unknown[]
  }

  interface Engine extends EventEmitter {
    files: TorrentFile[]
    swarm: Swarm
    torrent: TorrentInfo | null
    path: string
    server: import('node:http').Server & { index: TorrentFile; address(): { port: number } }
    connect(peer: string): void
    remove(cb: () => void): void
    listen(): void
    on(event: 'ready', listener: () => void): this
    on(event: 'verify', listener: (index: number) => void): this
    on(event: 'verifying', listener: () => void): this
    on(event: 'interested', listener: () => void): this
    on(event: 'uninterested', listener: () => void): this
    on(event: 'hotswap', listener: () => void): this
    on(event: 'invalid-piece', listener: () => void): this
    on(event: string, listener: (...args: unknown[]) => void): this
  }

  interface TorrentStreamOptions {
    port?: number
    peerPort?: number
    connections?: number
    blocklist?: Array<{ start: string; end: string }>
    path?: string
    hostname?: string
    [key: string]: unknown
  }

  function torrentStream(torrent: unknown, opts?: TorrentStreamOptions): Engine
  export = torrentStream
}

declare module 'parse-torrent' {
  interface ParsedTorrent {
    infoHash?: string
    name?: string
    [key: string]: unknown
  }

  function parseTorrent(torrent: unknown): ParsedTorrent
  namespace parseTorrent {
    function remote(
      torrent: string | Buffer | ParsedTorrent,
      cb: (err: Error | null, result: ParsedTorrent) => void
    ): void
  }
  export = parseTorrent
}

declare module 'range-parser' {
  interface Range {
    start: number
    end: number
  }
  type Ranges = Range[] & { type: string }
  function rangeParser(
    size: number,
    header: string,
    options?: { combine?: boolean }
  ): Ranges | -1 | -2
  export = rangeParser
}

declare module 'mime' {
  const mime: {
    getType(path: string): string | null
    getExtension(type: string): string | null
  }
  export = mime
}

declare module 'clivas' {
  const clivas: {
    height: number
    clear(): void
    line(str: string): void
    flush(): void
  }
  export = clivas
}

declare module 'inquirer' {
  interface Question {
    type: string
    name: string
    message: string
    choices?: Array<{ name: string; value: unknown }>
  }
  const inquirer: {
    prompt(questions: Question[]): Promise<Record<string, unknown>>
  }
  export = inquirer
}

declare module 'airplayer' {
  import { EventEmitter } from 'node:events'
  interface AirplayDevice extends EventEmitter {
    name: string
    play(url: string): void
    destroy(): void
  }
  interface AirplayList extends EventEmitter {
    once(event: 'update', listener: (device: AirplayDevice) => void): this
    destroy(): void
  }
  function airplayer(): AirplayList
  export = airplayer
}

declare module 'winreg' {
  interface RegistryItem {
    value: string
  }
  interface RegistryOptions {
    hive: string
    key: string
  }
  class Registry {
    static HKLM: string
    static HKCU: string
    constructor(opts: RegistryOptions)
    get(name: string, cb: (err: Error | null, item: RegistryItem) => void): void
  }
  export = Registry
}
