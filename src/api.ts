import torrentStream from 'torrent-stream'
import { createServer as httpCreateServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pipeline } from 'node:stream'
import rangeParser from 'range-parser'
import mime from 'mime'

interface BlocklistEntry {
  start: string
  end: string
}

export interface PeerflixOptions {
  index?: number
  type?: (name: string) => string | null
  filter?: (file: unknown) => boolean
  sort?: (a: unknown, b: unknown) => number
  blocklist?: string | BlocklistEntry[]
  port?: number
  peerPort?: number
  hostname?: string
  list?: boolean
  [key: string]: unknown
}

export function parseBlocklist(filename: string): BlocklistEntry[] {
  // TODO: support gzipped files
  const data = readFileSync(filename, { encoding: 'utf8' })
  const blocklist: BlocklistEntry[] = []
  for (const line of data.split('\n')) {
    const match = /^\s*[^#].*?\s*:\s*([a-f0-9.:]+?)\s*-\s*([a-f0-9.:]+?)\s*$/.exec(line)
    if (match) blocklist.push({ start: match[1], end: match[2] })
  }
  return blocklist
}

function createServer(
  e: ReturnType<typeof torrentStream>,
  opts: PeerflixOptions,
) {
  const server = httpCreateServer()
  let index: number | undefined = typeof opts.index === 'number' ? opts.index : undefined
  const getType = opts.type ?? ((name: string) => mime.getType(name))
  const filter = opts.filter ?? (() => true)

  const onready = () => {
    if (typeof index !== 'number') {
      const largest = e.files.reduce(
        (a: { length: number }, b: { length: number }) => a.length > b.length ? a : b,
      ) as (typeof e.files)[0]
      index = e.files.indexOf(largest)
    }
    e.files[index].select()
    ;(server as unknown as Record<string, unknown>).index = e.files[index]
    if (opts.sort) e.files.sort(opts.sort as (a: unknown, b: unknown) => number)
  }

  if (e.torrent) onready()
  else e.on('ready', onready)

  server.on('request', (request, response) => {
    const u = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`)
    const host = request.headers.host ?? 'localhost'

    const toPlaylist = () => {
      const toEntry = (file: { path: string }, i: number) =>
        `#EXTINF:-1,${file.path}\nhttp://${host}/${i}`
      return '#EXTM3U\n' + e.files.filter(filter).map(toEntry).join('\n')
    }

    const toJSON = () => {
      const totalPeers = e.swarm.wires
      const activePeers = totalPeers.filter((wire: { peerChoking: boolean }) => !wire.peerChoking)
      const totalLength = e.files.reduce((sum: number, f: { length: number }) => sum + f.length, 0)
      const toEntry = (file: { name: string; length: number }, i: number) => ({
        name: file.name,
        url: `http://${host}/${i}`,
        length: file.length,
      })
      return JSON.stringify({
        totalLength,
        downloaded: e.swarm.downloaded,
        uploaded: e.swarm.uploaded,
        downloadSpeed: Math.trunc(e.swarm.downloadSpeed()),
        uploadSpeed: Math.trunc(e.swarm.uploadSpeed()),
        totalPeers: totalPeers.length,
        activePeers: activePeers.length,
        files: e.files.filter(filter).map(toEntry),
      }, null, '  ')
    }

    // Allow CORS requests to specify arbitrary headers, e.g. 'Range',
    // by responding to the OPTIONS preflight request with the specified
    // origin and requested headers.
    if (
      request.method === 'OPTIONS' &&
      request.headers['access-control-request-headers']
    ) {
      response.setHeader('Access-Control-Allow-Origin', request.headers.origin ?? '*')
      response.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
      response.setHeader(
        'Access-Control-Allow-Headers',
        request.headers['access-control-request-headers'],
      )
      response.setHeader('Access-Control-Max-Age', '1728000')
      response.end()
      return
    }

    if (request.headers.origin) {
      response.setHeader('Access-Control-Allow-Origin', request.headers.origin)
    }

    let pathname = u.pathname
    if (pathname === '/') pathname = `/${index}`

    if (pathname === '/favicon.ico') {
      response.statusCode = 404
      response.end()
      return
    }

    if (pathname === '/.json') {
      const json = toJSON()
      response.setHeader('Content-Type', 'application/json; charset=utf-8')
      response.setHeader('Content-Length', Buffer.byteLength(json))
      response.end(json)
      return
    }

    if (pathname === '/.m3u') {
      const playlist = toPlaylist()
      response.setHeader('Content-Type', 'application/x-mpegurl; charset=utf-8')
      response.setHeader('Content-Length', Buffer.byteLength(playlist))
      response.end(playlist)
      return
    }

    for (let i = 0; i < e.files.length; i++) {
      if (pathname.slice(1) === e.files[i].name) {
        pathname = `/${i}`
        break
      }
    }

    const i = Number(pathname.slice(1))
    if (isNaN(i) || i >= e.files.length) {
      response.statusCode = 404
      response.end()
      return
    }

    const file = e.files[i]
    const rangeHeader = request.headers.range
    const rawRange = rangeHeader ? rangeParser(file.length, rangeHeader) : null
    const range = Array.isArray(rawRange) ? rawRange[0] as { start: number; end: number } : undefined

    response.setHeader('Accept-Ranges', 'bytes')
    response.setHeader('Content-Type', getType(file.name) ?? 'application/octet-stream')
    response.setHeader('transferMode.dlna.org', 'Streaming')
    response.setHeader(
      'contentFeatures.dlna.org',
      'DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01700000000000000000000000000000',
    )

    if (!range) {
      response.setHeader('Content-Length', file.length)
      if (request.method === 'HEAD') return response.end()
      pipeline(file.createReadStream(), response, (err) => {
        if (err && !response.writableEnded) response.destroy(err)
      })
      return
    }

    response.statusCode = 206
    response.setHeader('Content-Length', range.end - range.start + 1)
    response.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${file.length}`)
    if (request.method === 'HEAD') return response.end()
    pipeline(file.createReadStream(range), response, (err) => {
      if (err && !response.writableEnded) response.destroy(err)
    })
  })

  server.on('connection', (socket) => {
    socket.setTimeout(36000000)
  })

  return server
}

export default function peerflix(
  torrent: unknown,
  opts: PeerflixOptions = {},
): ReturnType<typeof torrentStream> {
  if (opts.blocklist && typeof opts.blocklist === 'string') {
    opts.blocklist = parseBlocklist(opts.blocklist)
  }

  const engine = torrentStream(torrent, {
    ...opts,
    port: opts.peerPort,
  })

  if (opts.list) return engine

  engine.on('uninterested', () => engine.swarm.pause())
  engine.on('interested', () => engine.swarm.resume())

  engine.server = createServer(engine, opts)

  engine.on('ready', () => {
    engine.server.listen(opts.port ?? 0, opts.hostname)
  })

  engine.listen()

  return engine
}
