"""Check the Git index and static build without printing matching content."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import zlib

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
rules = json.loads(Path(os.environ['OCB_PRIVACY_RULES']).read_text('utf8')) if 'OCB_PRIVACY_RULES' in os.environ else {}
blocked = set(rules.get('sha256', []))
patterns = [re.compile(s, re.I) for s in rules.get('patterns', [])]
patterns.extend([
    re.compile(r'[\w.+-]+@[\w.-]+\.[a-z]{2,}', re.I),
    re.compile(r'(?:[a-z]:[\\/]+Users[\\/]|/(?:Users|home)/)[^/\s\\]+', re.I),
    re.compile(r'\b(?:prj|team)_[a-zA-Z0-9]{16,}\b|[\w-]+\.vercel\.app\b', re.I),
])
private_path = re.compile(r'(^|/)(\.env[^/]*|\.vercel|node_modules|work|share|masters|__pycache__)(/|$)|\.(ocb|zip|mp4|log|pyc)$', re.I)


def check_text(value):
    if any(p.search(value) for p in patterns):
        raise ValueError('private identifier or address')


def check_image(data, png):
    # Allow image data and pixel density only. Reject text, EXIF, provenance,
    # unknown chunks and bytes hidden after the last image chunk.
    if png:
        if not data.startswith(b'\x89PNG\r\n\x1a\n'):
            raise ValueError('invalid PNG')
        pos, allowed = 8, {b'IHDR', b'IDAT', b'pHYs', b'IEND'}
    else:
        if data[:4] != b'RIFF' or data[8:12] != b'WEBP' or int.from_bytes(data[4:8], 'little') != len(data)-8:
            raise ValueError('invalid WebP')
        pos, allowed = 12, {b'VP8 ', b'VP8L', b'VP8X', b'ALPH'}
    while pos < len(data):
        if png:
            name = data[pos+4:pos+8]
            pos += 12 + int.from_bytes(data[pos:pos+4], 'big')
        else:
            name = data[pos:pos+4]
            length = int.from_bytes(data[pos+4:pos+8], 'little')
            pos += 8 + length + length % 2
        if name not in allowed:
            raise ValueError('unexpected image metadata')
        if name == b'IEND':
            break
    if pos != len(data):
        raise ValueError('invalid image length or trailing data')


def inspect(path, data):
    check_text(path)
    if private_path.search(path) or hashlib.sha256(data).hexdigest() in blocked:
        raise ValueError('excluded material')
    suffix = Path(path).suffix.lower()
    if suffix in ('.png', '.webp'):
        check_image(data, suffix == '.png')
    elif suffix == '.bin':
        stream = zlib.decompressobj()
        expert = re.fullmatch(r'EXP-\d{2}(?:-[a-f0-9]{12})?\.bin', Path(path).name)
        limit = 2048 * (2048 if expert else 1536) * 3
        raw = stream.decompress(data, limit+1)
        if len(raw) > limit or (expert and len(raw) != limit):
            raise ValueError('unexpected page dimensions')
        if not stream.eof or stream.unused_data:
            raise ValueError('invalid or appended page data')
    elif suffix == '.woff2':
        if data[:4] != b'wOF2' or any(data[28:48]):
            raise ValueError('unexpected font metadata or private block')
    else:
        text = data.decode('utf8')
        check_text(text)
        if path.startswith(('src/', 'public/', 'dist/')) and suffix in ('.js', '.css', '.html', '.webmanifest', '.svg'):
            # Allow one user-initiated visit from the Library, never a remote asset.
            if path in ('src/index.html', 'dist/index.html'):
                link = '<a id="customBook" href="https://customgamesandapps.com/" target="_blank" rel="noopener noreferrer" hidden>'
                text = text.replace(link, '', 1)
            if re.search(r'https?://(?!www\.w3\.org/)', text, re.I):
                raise ValueError('external application URL')


def staged():
    files = subprocess.check_output(['git', 'ls-files', '--stage', '-z']).split(b'\0')
    with subprocess.Popen(['git', 'cat-file', '--batch'], stdin=subprocess.PIPE, stdout=subprocess.PIPE) as git:
        try:
            for row in filter(None, files):
                info, name = row.split(b'\t', 1)
                mode, oid, stage = info.split()
                if mode not in (b'100644', b'100755') or stage != b'0':
                    raise ValueError('Unexpected link or unresolved index entry')
                git.stdin.write(oid+b'\n')
                git.stdin.flush()
                size = int(git.stdout.readline().split()[-1])
                yield name.decode('utf8'), git.stdout.read(size)
                git.stdout.read(1)
        finally:
            git.stdin.close()


def main():
    if len(sys.argv) == 2:
        check_text(Path(sys.argv[1]).read_text('utf8'))
        return
    count = 0
    for path, data in staged():
        try:
            inspect(path, data)
        except ValueError as e:
            raise SystemExit(f'Index entry {count+1} failed the privacy check ({e}).')
        count += 1
    if not count:
        raise SystemExit('No indexed files to inspect.')
    built = 0
    for f in Path('dist').rglob('*'):
        if f.is_file():
            inspect(f.as_posix(), f.read_bytes())
            built += 1
    print(f'Privacy checks passed for {count} indexed files and {built} built files.')


if __name__ == '__main__':
    main()
