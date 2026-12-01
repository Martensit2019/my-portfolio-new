"""Keep legacy presentation; disable old submissions and mark it as an archive."""
from pathlib import Path
import re
from html import escape
from urllib.parse import quote
root = Path(__file__).resolve().parents[1]
notice = '''<div data-archive-guard style="position:fixed;bottom:8px;left:8px;right:8px;z-index:2147483647;background:#17202c;color:#fff;padding:10px 16px;border-radius:8px;font:13px/1.5 Arial,sans-serif;text-align:center">Архивная демонстрация. Формы отключены. <a href="/portfolio" style="color:#c3d0ff;text-decoration:underline">Вернуться к портфолио</a></div>'''
form_notice = '<p data-archive-form-notice style="box-sizing:border-box;flex-basis:100%;width:100%;margin:0 0 12px;padding:8px 10px;border-radius:6px;background:#17202c;color:#fff;font:14px/1.5 Arial,sans-serif">Демонстрационная форма. Отправка отключена.</p>'
attribute = r'''\s+(?:{names})\b(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?'''


def strip_attributes(tag, names):
    return re.sub(attribute.format(names=names), '', tag, flags=re.I)


def disable_control(match):
    tag = match.group(0)
    tag = strip_attributes(tag, 'name|required|form|formaction|formmethod|formenctype|formtarget|formnovalidate|autocomplete|on[a-z]+')
    if re.match(r'<button\b', tag, flags=re.I):
        tag = strip_attributes(tag, 'type')
        tag = re.sub(r'\s*/?>$', ' type="button">', tag)
    if not re.search(r'\sdisabled\b', tag, flags=re.I):
        tag = re.sub(r'\s*(/?>)$', r' disabled\1', tag)
    return tag


def disable_form(match):
    attrs = strip_attributes(match.group(1), 'action|method|enctype|target|novalidate|on[a-z]+')
    content = re.sub(r'<(?:input|select|textarea|button)\b[^>]*>', disable_control, match.group(2), flags=re.I)
    return '<div' + attrs + ' role="group" aria-label="Демонстрационная форма" data-archive-form>' + form_notice + content + '</div>'


def prepare_dependencies(html, folder):
    # Remove obsolete dependency snippets kept in comments, not original snapshots.
    html = re.sub(r'[ \t]*<!--.*?-->', lambda match: '' if re.search(r'<script\b', match.group(0), flags=re.I) else match.group(0), html, flags=re.S)
    family = {'emilia': 'roboto', 'muztorgpro': 'montserrat', 'pod': 'pt-serif'}.get(folder, 'pt-sans')
    html = re.sub(r'<link\b[^>]*href=["\']https://fonts\.googleapis\.com/[^"\']+["\'][^>]*>', f'<link rel="stylesheet" href="/archive-vendor/fonts/{family}.css">', html, flags=re.I)
    html = re.sub(r'<script\b[^>]*src=["\']https://ajax\.googleapis\.com/ajax/libs/jquery/[^"\']+["\'][^>]*>\s*</script>', '<script src="/archive-vendor/jquery-3.8.0.min.js"></script>', html, flags=re.I)
    if folder == 'pod':
        html = re.sub(r'[ \t]*<link\b[^>]*href=["\']css/slick-theme\.css["\'][^>]*>\s*', '', html, flags=re.I)
    seen_scripts = set()

    def unique_script(match):
        source = match.group(1)
        if source in seen_scripts:
            return ''
        seen_scripts.add(source)
        return match.group(0)

    html = re.sub(r'[ \t]*<script\b[^>]*src=["\']([^"\']+)["\'][^>]*>\s*</script>', unique_script, html, flags=re.I)
    if '/archive-vendor/archive.css' not in html:
        html = html.replace('</head>', '<link rel="stylesheet" href="/archive-vendor/archive.css"></head>')
    if folder == 'emilia':
        address = 'Химки, Зелёная улица, 66'
        href = 'https://www.google.com/maps/search/?api=1&query=' + quote(address)
        label, height = 'Открыть в Google Maps', 450
    elif folder == 'alpek':
        address = 'Новосибирск, Мочищенское шоссе, 2Б'
        href = 'https://yandex.ru/maps/?text=' + quote(address)
        label, height = 'Открыть в Яндекс Картах', 400
    else:
        return html
    placeholder = f'<div class="archive-map" data-archive-map style="min-height:{height}px"><p><strong>Карта в архивном демо</strong></p><p>{escape(address)}</p><a href="{escape(href, quote=True)}" target="_blank" rel="noopener noreferrer">{label}</a></div>'
    return re.sub(r'<iframe\b[^>]*src=["\']https://(?:www\.google\.com/maps|yandex\.ru/map-widget)[^"\']+["\'][^>]*>\s*</iframe>', placeholder, html, flags=re.I | re.S)


paths = [path for folder in ['emilia','muztorgpro','togreece','alpek','pod','dogs'] for path in (root / 'public' / folder).rglob('*.html')]
for path in paths:
    folder = path.relative_to(root / 'public').parts[0]
    html = path.read_text(encoding='utf-8')
    # A separate, immutable snapshot of every original entry page.
    original = root / 'docs' / 'legacy-originals' / path.relative_to(root / 'public')
    if 'data-archive-guard' not in html and not original.exists():
        original.parent.mkdir(parents=True, exist_ok=True)
        original.write_text(html, encoding='utf-8')
    if not re.search(r'<meta\b[^>]*name=["\']robots["\']', html, flags=re.I):
        html = html.replace('</head>', '<meta name="robots" content="noindex,nofollow"></head>')
    # Replace the old JavaScript-only guard with a static archive marker.
    html = re.sub(r'<script\s+data-archive-guard\b[^>]*>.*?</script>\s*<div\b', '<div data-archive-guard', html, flags=re.I | re.S)
    if 'data-archive-guard' not in html:
        html = html.replace('<body>', '<body>' + notice)
    # Remove stale commented-out forms, then replace real forms with non-submitting containers.
    html = re.sub(r'[ \t]*<!--.*?-->', lambda match: '' if re.search(r'<form\b', match.group(0), flags=re.I) else match.group(0), html, flags=re.S)
    html = re.sub(r'<form\b([^>]*)>(.*?)</form\s*>', disable_form, html, flags=re.I | re.S)
    # GreeceTravel also has a contact block that was never a native form.
    html = html.replace('<div class="footer__form">', '<div class="footer__form" role="group" aria-label="Демонстрационная форма" data-archive-form>' + form_notice)
    html = re.sub(r'<(?:input\b(?=[^>]*\btype=["\'](?:text|email|tel)["\'])|textarea\b)[^>]*>', disable_control, html, flags=re.I)
    html = re.sub(r'<button\b[^>]*>(?=\s*Отправить\s*</button>)', disable_control, html, flags=re.I)
    # Repair a pre-existing missing script using the original available source.
    if folder == 'dogs':
        html = html.replace('js/main.min.js', 'js/main.js')
    html = prepare_dependencies(html, folder)
    path.write_text(html, encoding='utf-8')
print(f'Prepared {len(paths)} archive pages: forms are static demos; original snapshots preserved.')
