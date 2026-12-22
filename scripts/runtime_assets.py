"""Shared service worker, cache revision and release inventory policy."""

from __future__ import annotations

import re
from pathlib import Path


SHELL_SCRIPTS = {
  'js/theme.js', 'js/main.js', 'js/runtime-cache.js', 'js/core.js',
  'js/lib/common/base64.js', 'js/lib/common/runtime-resources.js', 'js/tool-manifest.js',
}
SHELL_FILES = SHELL_SCRIPTS | {'index.html', 'sw.js', 'manifest.json', 'css/style.css'}
DATA_FILES = {
  'assets/eff-short-wordlist-1.txt', 'assets/data/brotli-dictionary.bin',
  'assets/data/emoji.json', 'assets/data/network-reference.json',
}
MODULE = re.compile(r'js/(?:(?:tools|workers)/|lib/(?:[a-z][a-z0-9-]*/)+)[a-z][a-z0-9-]*\.js')
VENDOR = re.compile(r'(?:^|/)(?:vendors?|vendored|third[-_]?party|node_modules|dist|bundles?)(?:/|[.-])', re.I)
INVENTORY = re.compile(r'const (APP_SHELL|RUNTIME_ASSETS) = \[(.*?)\];', re.DOTALL)


def allowed_asset(name: str) -> bool:
  if name in SHELL_FILES or name in DATA_FILES:
    return True
  if MODULE.fullmatch(name) and not VENDOR.search(name):
    return True
  return bool(re.fullmatch(r'assets/(?:favicon-[\w-]+\.png|data/figlet/[\w-]+\.flf)', name))


def parse_inventory(source: str) -> tuple[list[str], list[str]]:
  inventories = INVENTORY.findall(source)
  if [name for name, _ in inventories] != ['APP_SHELL', 'RUNTIME_ASSETS']:
    raise ValueError('sw.js: APP_SHELL and RUNTIME_ASSETS must each appear once, in order')

  # Parse the complete arrays. Ignoring an expression or a differently quoted URL
  # would give the browser, the revision calculation and the ZIP different lists.
  seen = set()
  groups = []
  for name, body in inventories:
    if not re.fullmatch(r"\s*(?:'[^'\\]+'\s*,\s*)*(?:'[^'\\]+'\s*)?", body):
      raise ValueError(f'sw.js: {name} must contain only single-quoted local asset paths')
    refs = re.findall(r"'([^']+)'", body)
    for ref in refs:
      if ref in seen:
        raise ValueError(f'sw.js: duplicate asset in cache inventories: {ref}')
      seen.add(ref)
      if ref != './' and (not ref.startswith('./') or not allowed_asset(ref[2:])):
        raise ValueError(f'sw.js: disallowed runtime asset: {ref}')
    groups.append(refs)
  return groups[0], groups[1]


def asset_path(root: Path, ref: str) -> Path:
  path = root / ref
  if path.resolve() != path:
    raise ValueError(f'sw.js: runtime assets must not be symlinks: {ref}')
  if not path.is_file():
    raise FileNotFoundError(f'sw.js: missing file: {ref}')
  return path
