# Notas de Refatoração

## Dependências a substituir

Os packages abaixo trazem deps transitivas deprecadas e precisam ser forkeadas/reescritas.

---

### `torrent-stream@1.2.1`

**Problema:** pacote abandonado (~2016), última e única versão no npm. Traz:
- `mkdirp@0.3.5`
- `rimraf@2.7.1` → `glob@7.2.3` → `inflight@1.0.6`
- `flatten@0.0.1` (via parse-torrent@4 interno → magnet-uri)
- `parse-torrent-file@2.1.4`

**Ação:** fazer fork e reescrever usando APIs modernas (sem `mkdirp`, `rimraf`, `glob`). Alternativa: migrar para `webtorrent`, mas a API é completamente diferente e exige reescrita de `src/api.ts`.

---

### `parse-torrent@11.0.21`

**Problema:** versão atual, mas traz `node-domexception@1.0.0` via `cross-fetch-ponyfill` → `node-fetch` → `fetch-blob`. Em Deno, o `fetch` nativo já existe — o polyfill é desnecessário.

**Ação:** fazer fork removendo a dep `cross-fetch-ponyfill` e usando `fetch` nativo. Ou reimplementar o parsing de torrent/magnet diretamente.

---

### `airplayer@2.0.0`

**Problema:** última versão disponível, traz `xmldom@0.1.31` (CVE-2021-21366, corrigido apenas em `xmldom@0.5.0`).

**Ação:** fazer fork atualizando `xmldom` para `>=0.5.0`, ou reimplementar a descoberta de dispositivos AirPlay via mDNS nativo (usado apenas em `src/app.ts` linhas 408–415).
