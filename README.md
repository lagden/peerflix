# peerflix

Streaming torrent client for Node.js, written in TypeScript and powered by [Deno](https://deno.com).

## Requirements

- [Deno](https://deno.com) v2+

## Usage

Peerflix accepts a magnet link or a torrent file URL.

```
deno task start "magnet:?xt=urn:btih:ef330b39f4801d25b4245212e75a38634bfc856e" --vlc
```

Remember to put `"` around magnet links since they usually contain `&`.
Peerflix will print a terminal interface with the streaming URL. The `--vlc` flag opens VLC automatically when the torrent is ready.

![peerflix](https://raw.github.com/mafintosh/peerflix/master/screenshot.png)

To stream music from a torrent file:

```
deno task start "http://some-torrent/music.torrent" -a --vlc
```

The `-a` flag selects all files in the torrent. Otherwise peerflix picks the largest file.

```
deno task start --help
```

More examples:

```
deno task start magnet-link --list                            # interactive file picker
deno task start magnet-link --vlc -- --fullscreen            # pass --fullscreen to VLC
deno task start magnet-link --mplayer --subtitles sub.srt    # mplayer with subtitles
deno task start magnet-link --connection 200                  # limit to 200 peers
```

## Binary

Compile a standalone executable (no Deno runtime required on the target machine):

```bash
deno compile \
  --allow-net --allow-read --allow-write --allow-env --allow-run --allow-sys \
  --output peerflix \
  src/app.ts
```

Then run it directly:

```
./peerflix "magnet:?..." --vlc
```

Cross-compile for a different target with `--target`:

```bash
# Linux x86-64
deno compile --target x86_64-unknown-linux-gnu --output peerflix-linux src/app.ts \
  --allow-net --allow-read --allow-write --allow-env --allow-run --allow-sys

# Windows x86-64
deno compile --target x86_64-pc-windows-msvc --output peerflix.exe src/app.ts \
  --allow-net --allow-read --allow-write --allow-env --allow-run --allow-sys
```

## Configuration

Create a `.peerflixrc` file in your home directory or working directory (JSON format):

```json
{
  "vlc": true,
  "port": 9999
}
```

## Programmatic usage

```ts
import peerflix from './src/api.ts'

const engine = peerflix('magnet:?...', { port: 8888 })

engine.server.on('listening', () => {
  console.log('Streaming at http://localhost:' + engine.server.address().port)
})
```

For lower-level BitTorrent control, see [torrent-stream](https://github.com/mafintosh/torrent-stream).

## Development

```bash
deno task lint    # lint src/
deno task test    # run tests
deno task start -- --help
```

## Chromebook

Chromebooks refuse all incoming connections by default. To allow them:

```
sudo iptables -P INPUT ACCEPT
```

## Chromecast

For Chromecast support, see [peercast](https://github.com/mafintosh/peercast) or [castnow](https://github.com/xat/castnow).

## License

MIT
