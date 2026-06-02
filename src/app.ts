#!/usr/bin/env -S deno run --allow-net --allow-read --allow-write --allow-env --allow-run --allow-sys

import { parseArgs } from 'node:util'
import { cpus } from 'node:os'
import { exec, execFile } from 'node:child_process'
import { emitKeypressEvents } from 'node:readline'
import { sep } from 'node:path'
import clivas from 'clivas'
import inquirer from 'inquirer'
import parsetorrent from 'parse-torrent'
import peerflix from './api.ts'
import { bytes, loadRc, localAddress, openUrl } from './helpers.ts'
import type { PeerflixOptions } from './api.ts'
import { createRequire } from 'node:module'

// deno.jsonc version (fallback to package.json for Node.js compat)
const _require = createRequire(import.meta.url)
let _version = '0.39.0'
try {
  const pkg = _require('../deno.jsonc')
  if (typeof pkg?.version === 'string') _version = pkg.version
} catch {
  try {
    const pkg = _require('../package.json')
    if (typeof pkg?.version === 'string') _version = pkg.version
  } catch { /* use default */ }
}
const VERSION = _version

process.title = 'peerflix'

const defaultConnections = cpus().length > 1 ? 100 : 30

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  options: {
    connections: { type: 'string', short: 'c' },
    port: { type: 'string', short: 'p' },
    index: { type: 'string', short: 'i' },
    list: { type: 'boolean', short: 'l' },
    subtitles: { type: 'string', short: 't' },
    quiet: { type: 'boolean', short: 'q' },
    vlc: { type: 'boolean', short: 'v' },
    airplay: { type: 'boolean', short: 's' },
    mplayer: { type: 'boolean', short: 'm' },
    smplayer: { type: 'boolean', short: 'g' },
    mpchc: { type: 'boolean' },
    potplayer: { type: 'boolean' },
    mpv: { type: 'boolean', short: 'k' },
    omx: { type: 'boolean', short: 'o' },
    webplay: { type: 'boolean', short: 'w' },
    jack: { type: 'boolean', short: 'j' },
    path: { type: 'string', short: 'f' },
    blocklist: { type: 'string', short: 'b' },
    'no-quit': { type: 'boolean', short: 'n' },
    all: { type: 'boolean', short: 'a' },
    remove: { type: 'boolean', short: 'r' },
    hostname: { type: 'string', short: 'h' },
    peer: { type: 'string', short: 'e', multiple: true },
    'peer-port': { type: 'string', short: 'x' },
    'not-on-top': { type: 'boolean', short: 'd' },
    'on-downloaded': { type: 'string' },
    'on-listening': { type: 'string' },
    version: { type: 'boolean' },
  },
  allowPositionals: true,
})

const rc = loadRc('peerflix')

const argv = {
  ...rc,
  connections: values.connections !== undefined ? Number(values.connections) : defaultConnections,
  port: values.port !== undefined ? Number(values.port) : 8888,
  index: values.index !== undefined ? Number(values.index) : undefined,
  list: values.list ?? false,
  subtitles: values.subtitles,
  quiet: values.quiet ?? false,
  vlc: values.vlc ?? false,
  airplay: values.airplay ?? false,
  mplayer: values.mplayer ?? false,
  smplayer: values.smplayer ?? false,
  mpchc: values.mpchc ?? false,
  potplayer: values.potplayer ?? false,
  mpv: values.mpv ?? false,
  omx: values.omx ?? false,
  webplay: values.webplay ?? false,
  jack: values.jack ?? false,
  path: values.path,
  blocklist: values.blocklist,
  n: values['no-quit'] ?? false,
  all: values.all ?? false,
  remove: values.remove ?? false,
  hostname: values.hostname,
  peer: values.peer,
  peerPort: values['peer-port'] !== undefined ? Number(values['peer-port']) : undefined,
  d: values['not-on-top'] ?? false,
  'on-downloaded': values['on-downloaded'],
  'on-listening': values['on-listening'],
  version: values.version ?? false,
  _: positionals,
}

if (argv.version) {
  console.error(VERSION)
  process.exit(0)
}

const filename = argv._[0]
const onTop = !argv.d

function showHelp() {
  console.error('Usage: peerflix magnet-link-or-torrent [options]')
  console.error('')
  console.error('Options:')
  console.error('  -c, --connections  max connected peers                    [default: ' + defaultConnections + ']')
  console.error('  -p, --port         change the http port                   [default: 8888]')
  console.error('  -i, --index        change streamed file (index)')
  console.error('  -l, --list         list available files with corresponding index')
  console.error('  -t, --subtitles    load subtitles file')
  console.error('  -q, --quiet        be quiet')
  console.error('  -v, --vlc          autoplay in vlc*')
  console.error('  -s, --airplay      autoplay via AirPlay')
  console.error('  -m, --mplayer      autoplay in mplayer*')
  console.error('  -g, --smplayer     autoplay in smplayer*')
  console.error('      --mpchc        autoplay in MPC-HC player*')
  console.error('      --potplayer    autoplay in Potplayer*')
  console.error('  -k, --mpv          autoplay in mpv*')
  console.error('  -o, --omx          autoplay in omx**')
  console.error('  -w, --webplay      autoplay in webplay')
  console.error('  -j, --jack         autoplay in omx** using the audio jack')
  console.error('  -f, --path         change buffer file path')
  console.error('  -b, --blocklist    use the specified blocklist')
  console.error('  -n, --no-quit      do not quit peerflix on vlc exit')
  console.error('  -a, --all          select all files in the torrent')
  console.error('  -r, --remove       remove files on exit')
  console.error('  -h, --hostname     host name or IP to bind the server to')
  console.error('  -e, --peer         add peer by ip:port')
  console.error('  -x, --peer-port    set peer listening port')
  console.error('  -d, --not-on-top   do not float video on top')
  console.error('      --on-downloaded  script to call when file is 100% downloaded')
  console.error('      --on-listening   script to call when server goes live')
  console.error('      --version      prints current version')
}

if (!filename) {
  showHelp()
  console.error('Options passed after -- will be passed to your player')
  console.error('')
  console.error('  "peerflix magnet-link --vlc -- --fullscreen" will pass --fullscreen to vlc')
  console.error('')
  console.error('* Autoplay can take several seconds to start since it needs to wait for the first piece')
  console.error('** OMX player is the default Raspbian video player\n')
  process.exit(1)
}

let VLC_ARGS = '-q' + (onTop ? ' --video-on-top' : '') + ' --play-and-exit'
let OMX_EXEC = argv.jack ? 'omxplayer -r -o local ' : 'omxplayer -r -o hdmi '
let MPLAYER_EXEC = 'mplayer ' + (onTop ? '-ontop' : '') + ' -really-quiet -noidx -loop 0 '
let SMPLAYER_EXEC = 'smplayer ' + (onTop ? '-ontop' : '')
let MPV_EXEC = 'mpv ' + (onTop ? '--ontop' : '') + ' --really-quiet --loop=no '
const MPC_HC_ARGS = '/play'
let POTPLAYER_ARGS = ''

const enc = (s: string) => /\s/.test(s) ? JSON.stringify(s) : s

if (argv.subtitles) {
  VLC_ARGS += ' --sub-file=' + (process.platform === 'win32' ? argv.subtitles : enc(argv.subtitles))
  OMX_EXEC += ' --subtitles ' + enc(argv.subtitles)
  MPLAYER_EXEC += ' -sub ' + enc(argv.subtitles)
  SMPLAYER_EXEC += ' -sub ' + enc(argv.subtitles)
  MPV_EXEC += ' --sub-file=' + enc(argv.subtitles)
  POTPLAYER_ARGS += ' ' + enc(argv.subtitles)
}

if (argv._.length > 1) {
  const playerArgs = argv._.slice(1).join(' ')
  VLC_ARGS += ' ' + playerArgs
  OMX_EXEC += ' ' + playerArgs
  MPLAYER_EXEC += ' ' + playerArgs
  SMPLAYER_EXEC += ' ' + playerArgs
  MPV_EXEC += ' ' + playerArgs
  POTPLAYER_ARGS += ' ' + playerArgs
}

function watchVerifying(engine: ReturnType<typeof peerflix>) {
  const showVerifying = (i: number) => {
    const percentage = Math.round(((i + 1) / engine.torrent.pieces.length) * 100.0)
    clivas.clear()
    clivas.line('{yellow:Verifying downloaded:} ' + percentage + '%')
  }

  const startShowVerifying = () => {
    showVerifying(-1)
    engine.on('verify', showVerifying)
  }

  const stopShowVerifying = () => {
    clivas.clear()
    engine.removeListener('verify', showVerifying)
    engine.removeListener('verifying', startShowVerifying)
  }

  engine.on('verifying', startShowVerifying)
  engine.on('ready', stopShowVerifying)
}

function ontorrent(torrent: unknown) {
  if (argv.peerPort) argv.peerPort = Number(argv['peer-port'])

  const opts: PeerflixOptions = {
    ...argv,
    index: typeof argv.index === 'number' ? argv.index : undefined,
  }

  const engine = peerflix(torrent, opts)
  let hotswaps = 0
  let verified = 0
  let invalid = 0
  let airplayServer: { name: string; play(url: string): void } | null = null
  let downloadedPercentage = 0

  engine.on('verify', () => {
    verified++
    downloadedPercentage = Math.floor(verified / engine.torrent.pieces.length * 100)
  })

  engine.on('invalid-piece', () => {
    invalid++
  })

  if (argv.list) {
    const interactive = process.stdout.isTTY && process.stdin.isTTY && !!process.stdin.setRawMode

    const onready = () => {
      if (interactive) {
        const filenamesInOriginalOrder = engine.files.map((file) => file.path)
        inquirer.prompt([{
          type: 'list',
          name: 'file',
          message: 'Choose one file',
          choices: Array.from(engine.files)
            .sort((a, b) => a.path.localeCompare(b.path))
            .map((file) => ({
              name: file.name + ' : ' + bytes(file.length),
              value: filenamesInOriginalOrder.indexOf(file.path),
            })),
        }]).then((answers) => {
          argv.index = answers.file as number
          delete (argv as Record<string, unknown>).list
          ontorrent(torrent)
        })
      } else {
        engine.files.forEach((file, i) => {
          clivas.line('{3+bold:' + i + '} : {magenta:' + file.name + '} : {blue:' + bytes(file.length) + '}')
        })
        process.exit(0)
      }
    }

    if (engine.torrent) onready()
    else {
      watchVerifying(engine)
      engine.on('ready', onready)
    }
    return
  }

  engine.on('hotswap', () => {
    hotswaps++
  })

  const started = Date.now()
  const wires = engine.swarm.wires
  const swarm = engine.swarm

  const active = (wire: { peerChoking: boolean }) => !wire.peerChoking

  const peers: string[] = [].concat((argv.peer ?? []) as never[])
  peers.forEach((peer) => engine.connect(peer))

  if (argv['on-downloaded']) {
    let downloaded = false
    engine.on('uninterested', () => {
      if (!downloaded) exec(argv['on-downloaded'] as string)
      downloaded = true
    })
  }

  engine.server.on('listening', () => {
    const host = argv.hostname ?? localAddress()
    const href = 'http://' + host + ':' + engine.server.address().port + '/'
    const localHref = 'http://localhost:' + engine.server.address().port + '/'
    let currentFilename = engine.server.index.name.split('/').pop()!.replace(/\{|\}/g, '')
    let filelength = engine.server.index.length
    let player: string | null = null
    let paused = false
    let timePaused = 0
    let pausedAt: number | null = null

    VLC_ARGS += ' --meta-title="' + currentFilename.replace(/"/g, '\\"') + '"'

    if (argv.all) {
      currentFilename = engine.torrent.name
      filelength = engine.torrent.length
    }

    const registry = (
      hive: string,
      key: string,
      name: string,
      cb: (err: Error | null, item: { value: string }) => void,
    ) => {
      // deno-lint-ignore no-explicit-any
      const Registry = _require('winreg') as any
      const regKey = new Registry({ hive: Registry[hive], key })
      regKey.get(name, cb)
    }

    if (argv.vlc && process.platform === 'win32') {
      player = 'vlc'
      const runVLC = (regItem: { value: string }) => {
        const args = VLC_ARGS.split(' ')
        args.unshift(localHref)
        execFile(regItem.value + sep + 'vlc.exe', args)
      }
      registry('HKLM', '\\Software\\VideoLAN\\VLC', 'InstallDir', (err, regItem) => {
        if (err) {
          registry('HKLM', '\\Software\\WOW6432Node\\VideoLAN\\VLC', 'InstallDir', (err2, regItem2) => {
            if (err2) return
            runVLC(regItem2)
          })
        } else {
          runVLC(regItem)
        }
      })
    } else if (argv.mpchc && process.platform === 'win32') {
      player = 'mpc-hc'
      registry('HKCU', '\\Software\\MPC-HC\\MPC-HC', 'ExePath', (err, regItem) => {
        if (err) return
        exec('"' + regItem.value + '" "' + localHref + '" ' + MPC_HC_ARGS)
      })
    } else if (argv.potplayer && process.platform === 'win32') {
      player = 'potplayer'
      const runPotPlayer = (regItem: { value: string }) => {
        exec('"' + regItem.value + '" "' + localHref + '" ' + POTPLAYER_ARGS)
      }
      registry('HKCU', '\\Software\\DAUM\\PotPlayer64', 'ProgramPath', (err, regItem) => {
        if (err) {
          registry('HKCU', '\\Software\\DAUM\\PotPlayer', 'ProgramPath', (err2, regItem2) => {
            if (err2) return
            runPotPlayer(regItem2)
          })
        } else {
          runPotPlayer(regItem)
        }
      })
    } else {
      if (argv.vlc) {
        player = 'vlc'
        const root = '/Applications/VLC.app/Contents/MacOS/VLC'
        const home = (process.env.HOME ?? '') + root
        const vlc = exec(
          'vlc ' + VLC_ARGS + ' ' + localHref +
          ' || ' + root + ' ' + VLC_ARGS + ' ' + localHref +
          ' || ' + home + ' ' + VLC_ARGS + ' ' + localHref,
          (error) => { if (error) process.exit(0) },
        )
        vlc.on('exit', () => {
          if (!argv.n && (rc as Record<string, unknown>).quit !== false) process.exit(0)
        })
      }
    }

    if (argv.omx) {
      player = 'omx'
      const omx = exec(OMX_EXEC + ' ' + localHref)
      omx.on('exit', () => {
        if (!argv.n && (rc as Record<string, unknown>).quit !== false) process.exit(0)
      })
    }
    if (argv.mplayer) {
      player = 'mplayer'
      const mplayer = exec(MPLAYER_EXEC + ' ' + localHref)
      mplayer.on('exit', () => {
        if (!argv.n && (rc as Record<string, unknown>).quit !== false) process.exit(0)
      })
    }
    if (argv.smplayer) {
      player = 'smplayer'
      const smplayer = exec(SMPLAYER_EXEC + ' ' + localHref)
      smplayer.on('exit', () => {
        if (!argv.n && (rc as Record<string, unknown>).quit !== false) process.exit(0)
      })
    }
    if (argv.mpv) {
      player = 'mpv'
      const mpv = exec(MPV_EXEC + ' ' + localHref)
      mpv.on('exit', () => {
        if (!argv.n && (rc as Record<string, unknown>).quit !== false) process.exit(0)
      })
    }
    if (argv.webplay) {
      player = 'webplay'
      openUrl('https://85d514b3e548d934d8ff7c45a54732e65a3162fe.htmlb.in/#' + localHref)
    }
    if (argv.airplay) {
      // deno-lint-ignore no-explicit-any
      const airplayer = _require('airplayer') as any
      const list = airplayer()
      list.once('update', (device: { name: string; play(url: string): void }) => {
        airplayServer = device
        list.destroy()
        device.play(href)
      })
    }

    if (argv['on-listening']) exec((argv['on-listening'] as string) + ' ' + href)

    if (argv.quiet) return console.log('server is listening on ' + href)

    process.stdout.write(Buffer.from('G1tIG1sySg==', 'base64'))

    const interactive = !player && process.stdin.isTTY && !!process.stdin.setRawMode

    if (interactive) {
      emitKeypressEvents(process.stdin)
      process.stdin.on('keypress', (_ch, key: { name: string; ctrl: boolean } | null) => {
        if (!key) return
        if (key.name === 'c' && key.ctrl) return process.kill(process.pid, 'SIGINT')
        if (key.name === 'l' && key.ctrl) {
          const command = process.platform === 'win32' ? 'explorer'
            : process.platform === 'darwin' ? 'open'
            : 'xdg-open'
          return exec(command + ' ' + engine.path)
        }
        if (key.name !== 'space') return
        if (player) return

        if (!paused) {
          if (!argv.all) {
            engine.server.index.deselect()
          } else {
            engine.files.forEach((file) => file.deselect())
          }
          paused = true
          pausedAt = Date.now()
          draw()
          return
        }

        if (!argv.all) {
          engine.server.index.select()
        } else {
          engine.files.forEach((file) => file.select())
        }
        paused = false
        timePaused += Date.now() - (pausedAt ?? Date.now())
        draw()
      })
      process.stdin.setRawMode(true)
    }

    const draw = () => {
      const unchoked = engine.swarm.wires.filter(active)
      const timeCurrentPause = paused ? Date.now() - (pausedAt ?? 0) : 0
      const runtime = Math.floor((Date.now() - started - timePaused - timeCurrentPause) / 1000)
      const linesRemaining = clivas.height
      let peerslisted = 0

      clivas.clear()
      if (argv.airplay) {
        if (airplayServer) clivas.line('{green:streaming to} {bold:' + airplayServer.name + '} {green:using airplay}')
        else clivas.line('{green:streaming} {green:using airplay}')
      } else {
        clivas.line('{green:open} {bold:' + (player ?? 'vlc') + '} {green:and enter} {bold:' + href + '} {green:as the network address}')
      }
      clivas.line('')
      clivas.line('{yellow:info} {green:streaming} {bold:' + currentFilename + ' (' + bytes(filelength) + ')} {green:-} {bold:' + bytes(swarm.downloadSpeed()) + '/s} {green:from} {bold:' + unchoked.length + '/' + wires.length + '} {green:peers}    ')
      clivas.line('{yellow:info} {green:path} {cyan:' + engine.path + '}')
      clivas.line('{yellow:info} {green:downloaded} {bold:' + bytes(swarm.downloaded) + '} (' + downloadedPercentage + '%) {green:and uploaded }{bold:' + bytes(swarm.uploaded) + '} {green:in }{bold:' + runtime + 's} {green:with} {bold:' + hotswaps + '} {green:hotswaps}     ')
      clivas.line('{yellow:info} {green:verified} {bold:' + verified + '} {green:pieces and received} {bold:' + invalid + '} {green:invalid pieces}')
      clivas.line('{yellow:info} {green:peer queue size is} {bold:' + swarm.queued + '}')
      clivas.line('{80:}')

      if (interactive) {
        const openLoc = ' or CTRL+L to open download location}'
        if (paused) clivas.line('{yellow:PAUSED} {green:Press SPACE to continue download' + openLoc)
        else clivas.line('{50+green:Press SPACE to pause download' + openLoc)
      }

      clivas.line('')
      const remaining = linesRemaining - 9

      wires.every((wire) => {
        const tags: string[] = []
        if (wire.peerChoking) tags.push('choked')
        clivas.line('{25+magenta:' + wire.peerAddress + '} {10:' + bytes(wire.downloaded) + '} {10 + cyan:' + bytes(wire.downloadSpeed()) + '/s} {15 + grey:' + tags.join(', ') + '}   ')
        peerslisted++
        return remaining - peerslisted > 4
      })

      if (wires.length > peerslisted) {
        clivas.line('{80:}')
        clivas.line('... and ' + (wires.length - peerslisted) + ' more     ')
      }

      clivas.line('{80:}')
      clivas.flush()
    }

    setInterval(draw, 500)
    draw()
  })

  engine.server.once('error', () => {
    engine.server.listen(0, argv.hostname)
  })

  const onmagnet = () => {
    clivas.clear()
    clivas.line('{green:fetching torrent metadata from} {bold:' + engine.swarm.wires.length + '} {green:peers}')
  }

  if (typeof torrent === 'string' && (torrent as string).indexOf('magnet:') === 0 && !argv.quiet) {
    onmagnet()
    engine.swarm.on('wire', onmagnet)
  }

  engine.on('ready', () => {
    engine.swarm.removeListener('wire', onmagnet)
    if (!argv.all) return
    engine.files.forEach((file) => file.select())
  })

  const onexit = () => {
    clivas.line('')
    clivas.line('{yellow:info} {green:peerflix is exiting...}')
  }

  watchVerifying(engine)

  if (argv.remove) {
    const remove = () => {
      onexit()
      engine.remove(() => process.exit())
    }
    process.on('SIGINT', remove)
    process.on('SIGTERM', remove)
  } else {
    process.on('SIGINT', () => {
      onexit()
      process.exit()
    })
  }
}

parsetorrent.remote(filename, (err, parsedtorrent) => {
  if (err) {
    console.error(err.message)
    process.exit(1)
  }
  ontorrent(parsedtorrent)
})
