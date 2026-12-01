import { mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const root = new URL('../public/archive-vendor/', import.meta.url)
const manifest = { jquery: {}, fonts: [] }
const fontFamilies = [
  { id: 'roboto', family: 'Roboto', query: 'Roboto:wght@400..900', directory: 'roboto' },
  { id: 'pt-sans', family: 'PT Sans', query: 'PT+Sans:wght@400;700', directory: 'ptsans' },
  { id: 'pt-serif', family: 'PT Serif', query: 'PT+Serif:wght@700', directory: 'ptserif' },
  { id: 'montserrat', family: 'Montserrat', query: 'Montserrat:wght@400..900', directory: 'montserrat' },
]
const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36'
async function download(url) {
  const response = await fetch(url, { headers: { 'User-Agent': userAgent }, signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw new Error(`${response.status}: ${url}`)
  return Buffer.from(await response.arrayBuffer())
}
const sha256 = data => createHash('sha256').update(data).digest('hex')
await mkdir(new URL('fonts/', root), { recursive: true })
const jqueryUrl = 'https://code.jquery.com/jquery-3.8.0.min.js'
const jquery = await download(jqueryUrl)
if (!jquery.toString().startsWith('/*! jQuery v3.8.0')) throw new Error('Unexpected jQuery release')
await writeFile(new URL('jquery-3.8.0.min.js', root), jquery)
const jqueryLicense = 'https://raw.githubusercontent.com/jquery/jquery/3.8.0/LICENSE.txt'
await writeFile(new URL('jquery-LICENSE.txt', root), await download(jqueryLicense))
manifest.jquery = { version: '3.8.0', source: jqueryUrl, sha256: sha256(jquery), license: jqueryLicense }

await Promise.all(fontFamilies.map(async font => {
  const cssSource = `https://fonts.googleapis.com/css2?family=${font.query}&display=swap`
  const css = (await download(cssSource)).toString()
  const faces = [...css.matchAll(/\/\*\s*(cyrillic-ext|cyrillic|latin-ext|latin)\s*\*\/\s*(@font-face\s*\{[^}]+\})/g)]
  if (!faces.length) throw new Error(`No supported subsets for ${font.family}`)
  const files = []
  const localFaces = await Promise.all(faces.map(async ([, subset, face]) => {
    const remote = face.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.woff2)\)/)?.[1]
    if (!remote) throw new Error(`Expected WOFF2: ${font.family}/${subset}`)
    const bytes = await download(remote)
    const hash = sha256(bytes)
    const filename = `${font.id}-${subset}-${hash.slice(0, 12)}.woff2`
    await writeFile(new URL(`fonts/${filename}`, root), bytes)
    files.push({ subset, filename, source: remote, sha256: hash })
    return `/* ${subset} */\n${face.replace(remote, `./${filename}`)}`
  }))
  const localCss = localFaces.join('\n') + '\n'
  if (/https?:\/\//.test(localCss)) throw new Error(`External font URL left in ${font.family}`)
  await writeFile(new URL(`fonts/${font.id}.css`, root), localCss)
  const licenseSource = `https://raw.githubusercontent.com/google/fonts/main/ofl/${font.directory}/OFL.txt`
  await writeFile(new URL(`fonts/${font.id}-OFL.txt`, root), await download(licenseSource))
  manifest.fonts.push({ family: font.family, cssSource, licenseSource, files: files.sort((a, b) => a.filename.localeCompare(b.filename)) })
}))
manifest.fonts.sort((a, b) => a.family.localeCompare(b.family))
await writeFile(new URL('sources.json', root), JSON.stringify(manifest, null, 2) + '\n')
console.log(`Vendored jQuery ${manifest.jquery.version} and ${manifest.fonts.length} font families with licenses; runtime uses local files only.`)
