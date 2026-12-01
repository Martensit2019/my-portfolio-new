"""Archive only the owner's six existing demos and their same-origin assets."""
import concurrent.futures, json, re, urllib.request
from pathlib import Path
from urllib.parse import urljoin, urlparse, unquote

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://andreyspichak.ru'
STARTS = ['/emilia/', '/muztorgpro/', '/togreece/', '/alpek/index.html', '/pod/', '/dogs/']
ALLOWED = ('/emilia/', '/muztorgpro/', '/togreece/', '/alpek/', '/pod/', '/dogs/')
seen, errors, saved = set(), [], []

def download(path):
    url = ORIGIN + path
    try:
        request = urllib.request.Request(url, headers={'User-Agent': 'PortfolioMigration/1.0'})
        with urllib.request.urlopen(request, timeout=25) as response:
            raw = response.read()
            mime = response.headers.get('Content-Type', '')
        target = ROOT / 'public' / unquote(path.lstrip('/'))
        if path.endswith('/'):
            target = target / 'index.html'
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(raw)
        refs = []
        if 'text/html' in mime or path.endswith(('.css', '.js')):
            content = raw.decode('utf-8', errors='replace')
            refs += re.findall(r'''(?:src|href|poster)\s*=\s*["']([^"']+)["']''', content, re.I)
            refs += re.findall(r'''url\(\s*["']?([^\s)'";]+)''', content)
            # Common image references in legacy sliders.
            refs += re.findall(r'''["']((?:images|img|fonts)/[^"'\s]+\.(?:jpg|jpeg|png|svg|webp|woff2?|ttf|gif))["']''', content)
        paths = []
        for ref in refs:
            parsed = urlparse(urljoin(url, ref))
            p = parsed.path
            if parsed.netloc == 'andreyspichak.ru' and p.startswith(ALLOWED) and not p.endswith('.php'):
                paths.append(p)
        return path, paths, None
    except Exception as exc:
        return path, [], str(exc)

pending = set(STARTS)
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    while pending:
        batch = sorted(pending - seen)
        if not batch:
            break
        seen.update(batch)
        pending = set()
        for path, refs, error in pool.map(download, batch):
            if error:
                errors.append({'path': path, 'error': error})
            else:
                saved.append(path)
                pending.update(refs)
        print(f'Archived {len(saved)} assets; {len(errors)} unavailable', flush=True)

for filename in ['emilia-small.jpg', 'muztorgpro-small.jpg', 'togreece-small.jpg', 'alpek-small.jpg', 'pillow-small.jpg', 'dogs-small.jpg']:
    with urllib.request.urlopen(ORIGIN + '/images/works/' + filename) as response:
        (ROOT / 'public/projects' / filename).write_bytes(response.read())
with urllib.request.urlopen(ORIGIN + '/images/photo.jpg') as response:
    (ROOT / 'public/andrey-original.jpg').write_bytes(response.read())
(ROOT / 'docs/legacy-archive.json').write_text(json.dumps({'source': ORIGIN, 'saved': saved, 'errors': errors}, ensure_ascii=False, indent=2), encoding='utf-8')
