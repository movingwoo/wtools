"""Check the static site's execution paths without running any site code."""

from __future__ import annotations

import posixpath
import re
from html.parser import HTMLParser
from pathlib import Path


# HTTP(S) connections are needed for user-initiated DNS and certificate requests.
# FIGlet fonts are fetched as text, not installed as web fonts.
CSP = {
  'default-src': {"'self'"},
  'script-src': {"'self'"},
  'worker-src': {"'self'"},
  'style-src': {"'self'", "'unsafe-inline'"},
  'img-src': {"'self'", 'data:', 'blob:'},
  'connect-src': {"'self'", 'https:', 'http:'},
  **{key: {"'none'"} for key in ('object-src', 'font-src', 'base-uri', 'form-action')},
}


class SiteHTML(HTMLParser):
  def __init__(self, index: bool) -> None:
    super().__init__()
    self.index = index
    self.policy = False
    self.scripts = []

  def handle_starttag(self, tag, attrs):
    values = {key: (value or '').strip() for key, value in attrs}
    if len(values) != len(attrs) or any(key.startswith('on') for key in values):
      raise ValueError(f'duplicate attribute or inline event handler in <{tag}>')
    if any(value.lower().startswith('javascript:') for value in values.values()):
      raise ValueError(f'inline JavaScript URL in <{tag}>')
    if tag == 'meta' and values.get('http-equiv', '').lower() == 'content-security-policy':
      directives = {}
      for directive in values.get('content', '').split(';'):
        if directive.strip():
          name, *tokens = directive.split()
          if name in directives:
            raise ValueError(f'duplicate CSP directive: {name}')
          directives[name] = set(tokens)
      if self.policy or directives != CSP:
        changed = sorted(key for key in directives.keys() | CSP.keys() if directives.get(key) != CSP.get(key))
        raise ValueError(f'duplicate or unreviewed CSP directives: {changed}')
      self.policy = True
    if tag == 'script':
      src = values.get('src')
      if not self.index or not self.policy or src not in ('js/theme.js', 'js/main.js'):
        raise ValueError(f'unexpected script or script before CSP: {src}')
      self.scripts.append(src)
    if tag == 'link':
      rel = values.get('rel', '').lower().split()
      if 'stylesheet' in rel and values.get('href') not in ('css/style.css', '/css/style.css'):
        raise ValueError('only the local site stylesheet is allowed')
      if 'modulepreload' in rel or values.get('as', '').lower() in ('script', 'worker', 'style'):
        raise ValueError('unexpected executable preload')
    if tag in ('base', 'style', 'object', 'embed', 'iframe'):
      raise ValueError(f'unexpected <{tag}> in static HTML')

  def close(self):
    super().close()
    if self.index and (not self.policy or self.scripts != ['js/theme.js', 'js/main.js']):
      raise ValueError('expected a single CSP before the theme and main scripts')


# Keep JS loading sites simple enough to review offline. Import targets must be
# literals, apart from the router's generated module mapping and retry query.
JS_SPACE = r'(?:\s|/\*[\s\S]*?\*/|//[^\n]*\n)*'
STATIC_IMPORT = re.compile(
  r"""(?<!['"`$\w])(?:import|export)\b(?:[^;'"`()]*?\bfrom\b)?""" + JS_SPACE + r"""['"]([^'"]*)['"]""",
)
TOOL_MODULE = re.compile(r'"module"\s*:\s*"([^"]*)"')
DYNAMIC_IMPORT = re.compile(r'\bimport' + JS_SPACE + r'\(' + JS_SPACE)
LITERAL_IMPORT = re.compile(r"""(['"`])([^'"`]+)\1\s*\)""")
LOCAL_JS = re.compile(r'(?:\.\.?/)+[a-z0-9/-]+\.js')
WORKER_URL = r"""new\s+URL\s*\(\s*['"`]([^'"`]+)['"`]\s*,\s*import\.meta\.url\s*\)"""
WORKER_CONST = re.compile(r'\bconst\s+(\w+)\s*=\s*' + WORKER_URL + r'\s*;')
WORKER_CALL = re.compile(r'\bnew\s+(?:(?:window|globalThis|self)\.)?(?:Shared)?Worker\s*\(\s*')
WORKER_ARG = re.compile(r'(?:' + WORKER_URL + r'|(\w+))\s*[,)]')
DISALLOWED_CODE = re.compile(
  r'\b(?:WTOOLS_DEPENDENCIES|LIB|loadScript|loadCss|loadModule|vendorUrl|externalLibrary|importScripts)\b'
  r'|\b(?:require|eval|Function|addModule)\s*\(|\bWebAssembly\s*[.\[]'
  r"""|\b(?:createElement(?:NS)?|h)\s*\(\s*(?:[^,()\n]+,\s*)?['"`](?i:script|link)['"`]"""
  r"""|\.src\s*=\s*['"`](?:https?:|//|data:(?:text|application)/javascript|blob:)|<(?i:script\b[^>]*\bsrc\s*=)"""
  r"""|\bfetch\s*\(\s*(?:new\s+URL\s*\(\s*)?['"`](?:https?:|//)[^'"`?#]+\.(?:[cm]?js|wasm|css)[?#'"`]"""
  r"""|\bserviceWorker\s*\.\s*register\s*\((?!\s*['"]sw\.js['"]\s*[,)])"""
  r'|\b\w*WORKER_SOURCE\s*=|\bnew\s+Blob\s*\([\s\S]*?type\s*:\s*[\'"](?:text|application)/javascript',
)
BUNDLE_MARKERS = re.compile(
  r'/\*!|@license\b|@preserve\b|SPDX-License-Identifier:|sourceMappingURL\s*=|'
  r'\b(?:module\.exports|define\.amd|__webpack_require__|webpackChunk\w*)\b', re.I,
)
COPYRIGHT_HEADER = re.compile(r'^\s*(?://|/\*+|\*)\s*copyright\b', re.I | re.M)
# These attributed tables are fixed format data. Still check them for loaders and bundle markers.
FORMAT_TABLES = {'js/lib/archive/brotli-tables.js', 'js/lib/archive/bzip2-random.js'}


def script_refs(name: str, source: str) -> set[str]:
  match = DISALLOWED_CODE.search(source)
  if match:
    raise ValueError(f'unapproved runtime loader: {match[0][:80]}')
  imports = STATIC_IMPORT.findall(source)
  if name == 'js/tool-manifest.js':
    for ref in TOOL_MODULE.findall(source):
      if not re.fullmatch(r'\./tools/[a-z0-9-]+\.js', ref):
        raise ValueError(f'invalid tool module: {ref}')
      imports.append(ref)
  for call in DYNAMIC_IMPORT.finditer(source):
    arg = LITERAL_IMPORT.match(source, call.end())
    if arg:
      imports.append(arg[2].removesuffix('?retry=${Date.now()}'))
    elif name != 'js/main.js' or not source.startswith('specifier)', call.end()):
      raise ValueError('dynamic import must use a local JS literal')

  workers = []
  constants = dict(WORKER_CONST.findall(source))
  for call in WORKER_CALL.finditer(source):
    arg = WORKER_ARG.match(source, call.end())
    if not arg or not (arg[1] or arg[2] in constants):
      raise ValueError('Worker requires a local new URL(path, import.meta.url)')
    workers.append(arg[1] or constants[arg[2]])

  def resolve(ref):
    target = posixpath.normpath(posixpath.join(posixpath.dirname(name), ref))
    if not LOCAL_JS.fullmatch(ref) or not target.startswith('js/'):
      raise ValueError(f'non-local module or Worker: {ref}')
    return target

  targets = {resolve(ref) for ref in imports}
  if name.startswith(('js/lib/', 'js/workers/')) and any(not ref.startswith('js/lib/') for ref in targets):
    raise ValueError('implementation and Worker modules may only import js/lib modules')
  for ref in workers:
    target = resolve(ref)
    if not target.startswith('js/workers/'):
      raise ValueError(f'Worker must use a js/workers entry point: {ref}')
    targets.add(target)
  return targets


def check_runtime_code(root: Path, files: list[Path]) -> None:
  graph = {}
  for path in files:
    if path.suffix not in ('.html', '.js', '.css'):
      continue
    name = path.as_posix()
    source = (root / path).read_text(encoding='utf-8')
    try:
      if path.suffix == '.html':
        parser = SiteHTML(name == 'index.html')
        parser.feed(source)
        parser.close()
        continue
      if (BUNDLE_MARKERS.search(source) or (name not in FORMAT_TABLES and COPYRIGHT_HEADER.search(source))
          or any(len(line) > 4096 for line in source.splitlines())):
        raise ValueError('unexpected bundled or minified code')
      if path.suffix == '.css':
        if re.search(r"""@import\b|url\s*\(\s*['"]?(?:https?:|//|javascript:)""", source, re.I):
          raise ValueError('unexpected stylesheet import or external URL')
      else:
        graph[name] = script_refs(name, source)
    except ValueError as error:
      raise ValueError(f'{name}: {error}') from error

  # Reachability includes lazy tool mappings, dynamic imports and Worker URLs.
  pending = ['js/theme.js', 'js/main.js', 'sw.js']
  used = set()
  while pending:
    name = pending.pop()
    if name in used:
      continue
    if name not in graph:
      raise ValueError(f'missing runtime module: {name}')
    used.add(name)
    pending.extend(graph[name])
  if unused := sorted(graph.keys() - used):
    raise ValueError(f'unreferenced runtime code: {unused}')
