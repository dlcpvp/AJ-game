"""Build the offline edition using only the Python standard library."""
import base64
import json
import re
from pathlib import Path

source = Path(__file__).resolve().parent
project = source.parent


def asset(path, mime):
    data = base64.b64encode(path.read_bytes()).decode('ascii')
    return f'data:{mime};base64,{data}'


def icon(match):
    name = match.group(1)
    return f'<svg class="icon" aria-hidden="true"><use href="#i-{name}"></use></svg>'


page = re.sub(r'{{icon-([a-z]+)}}', icon, (source / 'game.html').read_text(encoding='utf-8'))
for name, filename in [('css', 'style.css'), ('art', 'art.js'),
                       ('engine', 'flight.js'), ('app', 'app.js')]:
    page = page.replace('{{' + name + '}}', (source / filename).read_text(encoding='utf-8'))
for name, path, mime in [('cover', source / 'assets/twilight.webp', 'image/webp'),
                         ('sectors', source / 'assets/sectors.webp', 'image/webp'),
                         ('bgm', project / 'sound/bgm.mp3', 'audio/mpeg'),
                         ('arcade', project / 'font/arcadeclassic.ttf', 'font/ttf'),
                         ('favicon', project / 'image/player.png', 'image/png')]:
    page = page.replace('{{' + name + '}}', asset(path, mime))
archive = re.findall(r'Score:([\d.]+) Retry:[\d.]+ Time:([\d.]+)',
                     (project / 'Transocks.py_log1.txt').read_text(encoding='utf-8'))
page = page.replace('{{legacy}}', json.dumps([(int(float(s)), float(t)) for s, t in archive]))
(project / 'index.html').write_text(page, encoding='utf-8')
