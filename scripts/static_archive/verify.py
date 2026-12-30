"""Fail closed on output changes, missing credits, or broken paths and anchors."""
import argparse
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

BASE = '/nba_predictor/'
REVIEWED = '09cea350293395734f1ae6329fbed4a333593590a93af138690c70aa4403f7bb'
SOURCES = {
    'https://en.wikipedia.org/w/index.php?title=2026_NBA_Finals&oldid=1389879573',
    'https://en.wikipedia.org/w/index.php?title=Template:New_York_Knicks_roster&oldid=1393038758',
    'https://en.wikipedia.org/w/index.php?title=Template:San_Antonio_Spurs_roster&oldid=1392571248',
    'https://creativecommons.org/licenses/by-sa/4.0/',
}


class Page(HTMLParser):
    def __init__(self, content):
        super().__init__()
        self.ids = set()
        self.links = []
        self.credits = set()
        self.feed(content)
        self.close()
        if self.credits != SOURCES:
            raise ValueError('Missing credit or license')

    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key == 'id':
                if value in self.ids:
                    raise ValueError(f'Duplicate id {value}')
                self.ids.add(value)
            if key in ('href', 'src'):
                if tag == 'a' and value in SOURCES:
                    self.credits.add(value)
                elif value.startswith((BASE, '#')) or value == './':
                    self.links.append(value)
                else:
                    raise ValueError(f'Unexpected URL {value}')


def verify(folder):
    files = {}
    if folder.is_symlink() or not folder.is_dir():
        raise ValueError('Expected an isolated directory')
    for path in folder.rglob('*'):
        if path.is_symlink() or not (path.is_file() or path.is_dir()):
            raise ValueError(f'Unexpected entry {path}')
        if path.is_file():
            if path.stat().st_nlink != 1:
                raise ValueError(f'Unexpected hard link {path}')
            files[path.relative_to(folder).as_posix()] = path.read_bytes()
    manifest = ''.join(f'{sha256(data).hexdigest()}  {name}\n' for name, data in sorted(files.items()))
    digest = sha256(manifest.encode()).hexdigest()
    if digest != REVIEWED:
        raise ValueError(f'Unreviewed output {digest}')
    pages = {name: Page(data.decode()) for name, data in files.items() if name.endswith('.html')}
    links = 0
    for name, page in pages.items():
        for link in page.links:
            target = urlsplit(urljoin(BASE + name, link))
            key = target.path.removeprefix(BASE)
            if target.path.endswith('/'):
                key += 'index.html'
            if key not in files or (target.fragment and unquote(target.fragment) not in pages[key].ids):
                raise ValueError(f'Broken link on {name} to {link}')
            links += 1
    print(f'{len(files)} files, {len(pages)} documents, {links} internal references, SHA-256 {digest}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    verify(parser.parse_args().folder)
