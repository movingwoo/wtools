#!/usr/bin/env python3
"""Validate W-Tools static assets and tool registrations without dependencies."""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path

from audit_dependencies import load_registry
from generate_brotli_data import validate_local as validate_brotli_data
from runtime_assets import SHELL_FILES, SHELL_SCRIPTS, allowed_asset, parse_inventory
from runtime_code import TOOL_MODULE, check_runtime_code
from update_cache_version import expected_revision


ROOT = Path(__file__).resolve().parents[1]
LOCAL_REF = re.compile(r"""(?:src|href)=["']([^"'#]+)["']""")
TOOL_REF = re.compile(r"""(?:tool|symTool|deflateTool)\(\s*\{\s*id:\s*'([^']+)'""")
CAT_REF = re.compile(r"""const CAT = '([^']+)';""")
PLAYWRIGHT_CI_IMAGES = {
  '1.62.1': 'mcr.microsoft.com/playwright:v1.62.1-noble@sha256:'
            'dcc5531e97840b9b5e794f2814476b21571c5124a3fca2267d73041f56e7580e',
}
# 현재 고정 이미지를 쓰는 브라우저 워크플로. compatibility.yml은 최소 기준선 이미지를
# 의도적으로 쓰며 scripts/audit_ci_baseline.py가 따로 검증한다.
CURRENT_IMAGE_BROWSER_WORKFLOWS = ('validate.yml', 'maintenance.yml')
REVIEWED_BROWSER_WORKFLOWS = frozenset(CURRENT_IMAGE_BROWSER_WORKFLOWS) | {'compatibility.yml'}
WORKFLOW_PLAIN_VALUE = re.compile(r'^\s*[A-Za-z_][\w-]*:\s+(.+?)\s*$')


class Validation:
  def __init__(self) -> None:
    self.errors: list[str] = []
    self.checked_files: set[Path] = set()

  def error(self, message: str) -> None:
    self.errors.append(message)

  def require_file(self, path: Path, source: str) -> None:
    path = path.resolve()
    try:
      path.relative_to(ROOT)
    except ValueError:
      self.error(f'{source}: path escapes the repository: {path}')
      return
    if not path.is_file():
      self.error(f'{source}: missing file: {path.relative_to(ROOT)}')
    else:
      self.checked_files.add(path)


def local_path(ref: str, parent: Path) -> Path | None:
  parsed = urllib.parse.urlparse(ref)
  if parsed.scheme or parsed.netloc or ref.startswith(('data:', '#')):
    return None
  return (parent / urllib.parse.unquote(parsed.path)).resolve()


def parse_categories(validation: Validation) -> set[str]:
  source = (ROOT / 'js/core.js').read_text(encoding='utf-8')
  match = re.search(r'export const categories = \[(.*?)\];', source, re.DOTALL)
  if not match:
    validation.error('js/core.js: categories registry not found')
    return set()
  return set(re.findall(r"'([^']+)'", match.group(1)))


def validate_tools(validation: Validation) -> None:
  categories = parse_categories(validation)
  main = (ROOT / 'js/main.js').read_text(encoding='utf-8')
  manifest_path = ROOT / 'js/tool-manifest.js'
  try:
    manifest = manifest_path.read_text(encoding='utf-8')
  except OSError as error:
    validation.error(f'js/tool-manifest.js: {error}')
    manifest = ''
  imported_modules = {ROOT / 'js' / ref for ref in TOOL_MODULE.findall(manifest)
                      if re.fullmatch(r'\./tools/[a-z0-9-]+\.js', ref)}
  tool_modules = set((ROOT / 'js/tools').glob('*.js'))
  tool_specs = set((ROOT / 'tests/tools').glob('*.spec.js'))
  expected_specs = {
    ROOT / 'tests/tools' / f'{path.stem}.spec.js'
    for path in tool_modules
  }

  for missing in sorted(tool_modules - imported_modules):
    validation.error(f'js/tool-manifest.js: tool module is not mapped: {missing.relative_to(ROOT)}')
  for extra in sorted(imported_modules - tool_modules):
    validation.error(f'js/tool-manifest.js: mapped tool module is missing: {extra.relative_to(ROOT)}')
  for missing in sorted(expected_specs - tool_specs):
    module = ROOT / 'js/tools' / f'{missing.name.removesuffix(".spec.js")}.js'
    validation.error(
      f'{module.relative_to(ROOT)}: missing test spec: {missing.relative_to(ROOT)}'
    )
  for extra in sorted(tool_specs - expected_specs):
    validation.error(
      f'{extra.relative_to(ROOT)}: no matching tool module; '
      f'spec filename must match js/tools/<module>.js'
    )

  ids: list[str] = []
  for path in sorted(tool_modules):
    source = path.read_text(encoding='utf-8')
    match = CAT_REF.search(source)
    if not match:
      validation.error(f'{path.relative_to(ROOT)}: CAT declaration not found')
    elif match.group(1) not in categories:
      validation.error(f'{path.relative_to(ROOT)}: unknown category: {match.group(1)}')

    module_ids = TOOL_REF.findall(source)
    if not module_ids:
      validation.error(f'{path.relative_to(ROOT)}: no tool registrations found')
    for tool_id in module_ids:
      if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', tool_id):
        validation.error(f'{path.relative_to(ROOT)}: invalid tool ID: {tool_id}')
    ids.extend(module_ids)

  manifest_ids = re.findall(r'^    "id": "([a-z0-9-]+)",$', manifest, re.MULTILINE)
  if Counter(manifest_ids) != Counter(ids):
    missing = sorted(set(ids) - set(manifest_ids))
    extra = sorted(set(manifest_ids) - set(ids))
    validation.error(
      f'js/tool-manifest.js: metadata IDs differ from implementations '
      f'(missing={missing}, extra={extra})'
    )
  if "import { TOOL_MANIFESTS } from './tool-manifest.js';" not in main:
    validation.error('js/main.js: tool manifest import is required')
  if 'registerToolManifests(TOOL_MANIFESTS);' not in main:
    validation.error('js/main.js: tool metadata must be registered before routing')

  for tool_id, count in Counter(ids).items():
    if count > 1:
      validation.error(f'duplicate tool ID: {tool_id} ({count} registrations)')
  print(
    f'Validated {len(ids)} unique tool registrations and '
    f'{len(tool_specs)} matching specs across {len(tool_modules)} modules.'
  )


def validate_brotli_assets(validation: Validation) -> None:
  dictionary = ROOT / 'assets/data/brotli-dictionary.bin'
  tables = ROOT / 'js/lib/archive/brotli-tables.js'
  for path in (dictionary, tables):
    validation.require_file(path, 'Brotli normative data')
  try:
    validate_brotli_data(dictionary, tables)
    worker = (ROOT / 'js/workers/archive-codec.js').read_text(encoding='utf-8')
    request = re.search(
      r"fetch\(new URL\('\.\./\.\./assets/data/brotli-dictionary\.bin', import\.meta\.url\), \{"
      r"\s*integrity: '([^']+)'", worker,
    )
    if not request or request.group(1) != sha384(dictionary.read_bytes()):
      validation.error('archive-codec.js: Brotli dictionary request must use the matching SHA-384 SRI pin')
  except (OSError, ValueError) as error:
    validation.error(f'Brotli normative data: {error}')


def sha384(data: bytes) -> str:
  digest = hashlib.sha384(data).digest()
  return 'sha384-' + base64.b64encode(digest).decode('ascii')


def validate_test_dependencies(validation: Validation) -> None:
  try:
    pins = load_registry(ROOT / 'tests/dependencies.json')['tests']
    package = json.loads((ROOT / 'tests/package.json').read_text(encoding='utf-8'))
    lock = json.loads((ROOT / 'tests/package-lock.json').read_text(encoding='utf-8'))['packages']
    versions = {entry['package']: entry['version'] for entry in pins.values()}
    for name, manifest in (('package.json', package), ('package-lock.json', lock[''])):
      if manifest.get('devDependencies') != versions or manifest.get('dependencies'):
        validation.error(f'tests/{name}: dependencies differ from tests/dependencies.json')
    for entry in pins.values():
      name = entry['package']
      locked = lock.get(f'node_modules/{name}', {})
      for key in ('version', 'resolved', 'integrity', 'license'):
        if locked.get(key) != entry['source' if key == 'resolved' else key]:
          validation.error(f'tests/dependencies.json: {name} {key} differs from tests/package-lock.json')
  except (OSError, ValueError, KeyError, TypeError) as error:
    validation.error(f'test dependency pins: {error}')
    return
  print(f'Checked {len(pins)} test-only npm pins against the package and lock files.')


def validate_document_assets(validation: Validation) -> set[Path]:
  index = ROOT / 'index.html'
  for ref in LOCAL_REF.findall(index.read_text(encoding='utf-8')):
    target = local_path(ref, ROOT)
    if target:
      validation.require_file(target, 'index.html')

  manifest_path = ROOT / 'manifest.json'
  try:
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
  except (json.JSONDecodeError, OSError) as error:
    validation.error(f'manifest.json: {error}')
    return set()
  for key, expected in {'id': './', 'start_url': './', 'scope': './', 'display': 'standalone'}.items():
    if manifest.get(key) != expected:
      validation.error(f'manifest.json: {key} must be {expected!r}')
  for icon in manifest.get('icons', []):
    target = local_path(icon.get('src', ''), ROOT)
    if target:
      validation.require_file(target, 'manifest.json')
      if target.is_file() and icon.get('type') == 'image/png':
        data = target.read_bytes()
        if len(data) < 24 or data[:8] != b'\x89PNG\r\n\x1a\n':
          validation.error(f'manifest.json: icon is not a PNG: {target.relative_to(ROOT)}')
        else:
          dimensions = f'{int.from_bytes(data[16:20], "big")}x{int.from_bytes(data[20:24], "big")}'
          if dimensions != icon.get('sizes'):
            validation.error(
              f'manifest.json: {target.relative_to(ROOT)} is {dimensions}, '
              f'not declared {icon.get("sizes")}'
            )
  return validation.checked_files


def validate_node_versions(validation: Validation) -> None:
  def read_version(path: Path) -> str:
    try:
      return path.read_text(encoding='utf-8').strip()
    except OSError as error:
      validation.error(f'{path.relative_to(ROOT)}: {error}')
      return ''

  root_version = read_version(ROOT / '.node-version')
  test_version = read_version(ROOT / 'tests' / '.node-version')
  if not root_version or not test_version:
    return
  if root_version != test_version:
    validation.error(
      f'Node.js version mismatch: .node-version={root_version}, '
      f'tests/.node-version={test_version}'
    )
  try:
    package = json.loads((ROOT / 'tests' / 'package.json').read_text(encoding='utf-8'))
    expected_range = f'>={root_version.split(".")[0]} <{int(root_version.split(".")[0]) + 1}'
    if package.get('engines', {}).get('node') != expected_range:
      validation.error(
        f'tests/package.json: engines.node must be {expected_range!r} '
        f'to match .node-version'
      )
  except (json.JSONDecodeError, OSError, ValueError) as error:
    validation.error(f'tests/package.json Node.js version policy: {error}')


def playwright_ci_images_match(images: list[str], expected_image: str) -> bool:
  return bool(images) and all(image == expected_image for image in images)


def unreviewed_browser_workflows() -> list[str]:
  names = []
  for path in sorted((ROOT / '.github' / 'workflows').glob('*.yml')):
    if path.name in REVIEWED_BROWSER_WORKFLOWS:
      continue
    try:
      source = path.read_text(encoding='utf-8')
    except OSError:
      continue
    if re.search(r'\bplaywright\s+test\b', source):
      names.append(path.name)
  return names


def validate_playwright_ci(validation: Validation) -> None:
  try:
    package = json.loads((ROOT / 'tests' / 'package.json').read_text(encoding='utf-8'))
    lock = json.loads((ROOT / 'tests' / 'package-lock.json').read_text(encoding='utf-8'))
    versions = {
      'tests/package.json': package['devDependencies']['@playwright/test'],
      'tests/package-lock.json root': lock['packages']['']['devDependencies']['@playwright/test'],
      'tests/package-lock.json package': lock['packages']['node_modules/@playwright/test']['version'],
    }
  except (KeyError, json.JSONDecodeError, OSError) as error:
    validation.error(f'Playwright CI version policy: {error}')
    return

  if len(set(versions.values())) != 1:
    details = ', '.join(f'{source}={version}' for source, version in versions.items())
    validation.error(f'Playwright versions do not match: {details}')
    return

  version = next(iter(versions.values()))
  expected_image = PLAYWRIGHT_CI_IMAGES.get(version)
  if not expected_image:
    validation.error(
      f'Playwright {version}: add a reviewed, digest-pinned CI image to '
      'PLAYWRIGHT_CI_IMAGES'
    )
    return

  for name in CURRENT_IMAGE_BROWSER_WORKFLOWS:
    relative_path = f'.github/workflows/{name}'
    path = ROOT / relative_path
    try:
      source = path.read_text(encoding='utf-8')
    except OSError as error:
      validation.error(f'{relative_path}: {error}')
      continue
    images = re.findall(r'^\s*image:\s*(mcr\.microsoft\.com/playwright:\S+)\s*$', source, re.MULTILINE)
    if not playwright_ci_images_match(images, expected_image):
      validation.error(
        f'{relative_path}: expected one or more identical Playwright CI images '
        f'{expected_image!r}, got {images!r}'
      )
    if re.search(r'\bplaywright\s+install\b', source):
      validation.error(
        f'{relative_path}: Playwright browsers must come from the pinned CI image, '
        'not a runtime install'
      )
    if name == 'validate.yml' and not re.search(r'^  browser-smoke:\s*$', source, re.MULTILINE):
      validation.error(
        f'{relative_path}: browser-smoke job id is required by the main branch ruleset'
      )

  # 브라우저를 띄우는 워크플로가 늘어나면 러너에 브라우저가 없어 반드시 실패한다.
  # 검토한 워크플로 밖에서 새 실행이 생기지 않도록 막는다.
  for name in unreviewed_browser_workflows():
    validation.error(
      f'.github/workflows/{name}: browser tests must run in a reviewed, '
      'digest-pinned Playwright workflow'
    )

  nightly_path = '.github/workflows/nightly.yml'
  try:
    nightly = (ROOT / nightly_path).read_text(encoding='utf-8')
  except OSError as error:
    validation.error(f'{nightly_path}: {error}')
  else:
    if 'python3 scripts/check_security_headers.py' not in nightly:
      validation.error(f'{nightly_path}: production security header check is required')
    if re.search(r'\bplaywright\b', nightly, re.IGNORECASE):
      validation.error(f'{nightly_path}: browser regression tests do not belong in the nightly header check')


def ambiguous_workflow_plain_values(source: str) -> list[int]:
  lines = []
  for line_number, line in enumerate(source.splitlines(), 1):
    match = WORKFLOW_PLAIN_VALUE.match(line)
    if not match:
      continue
    value = match.group(1)
    if value in {'|', '|-', '>', '>-'}:
      continue
    if len(value) >= 2 and value[0] == value[-1] and value[0] in {'\'', '"'}:
      continue
    if ': ' in value:
      lines.append(line_number)
  return lines


def validate_workflow_plain_values(validation: Validation) -> None:
  for path in sorted((ROOT / '.github' / 'workflows').glob('*.yml')):
    try:
      source = path.read_text(encoding='utf-8')
    except OSError as error:
      validation.error(f'{path.relative_to(ROOT)}: {error}')
      continue
    for line_number in ambiguous_workflow_plain_values(source):
      validation.error(
        f'{path.relative_to(ROOT)}:{line_number}: plain YAML value contains ": "; '
        'quote the whole value or use a block scalar'
      )


def validate_app_shell(validation: Validation) -> list[str]:
  source = (ROOT / 'sw.js').read_text(encoding='utf-8')
  try:
    shell_refs, runtime_refs = parse_inventory(source)
  except ValueError as error:
    validation.error(str(error))
    return []
  essential_shell = {'./'} | {'./' + name for name in SHELL_FILES}
  for ref in sorted(essential_shell - set(shell_refs)):
    validation.error(f'sw.js: essential shell asset is missing: {ref}')
  if any(ref not in essential_shell and not ref.startswith('./assets/favicon-') for ref in shell_refs):
    validation.error('sw.js: tool engines and large data must stay out of the shell precache')

  refs = shell_refs + runtime_refs
  normalized = {ROOT / ref for ref in refs if ref != './'}
  required = set(validation.checked_files)
  for directory in ('js', 'css', 'assets', 'vendor', 'third-party', 'third_party'):
    for path in (ROOT / directory).rglob('*'):
      if path.name == '.DS_Store' or path.suffix == '.md' or path.is_dir():
        continue
      relative = path.relative_to(ROOT).as_posix()
      if not allowed_asset(relative) or path.is_symlink():
        validation.error(f'disallowed runtime asset: {relative}')
      required.add(path)
  for path in ROOT.iterdir():
    if path.is_file() and path.suffix.lower() in {'.js', '.cjs', '.mjs', '.wasm', '.css', '.html'}:
      if path.name not in ('sw.js', 'index.html', '404.html'):
        validation.error(f'disallowed runtime asset: {path.name}')
  for path in sorted(required - normalized):
    validation.error(f'sw.js APP_SHELL: required local asset is not cached: {path.relative_to(ROOT)}')

  try:
    revision = expected_revision(source, ROOT)
    if f"const CACHE_REVISION = '{revision}';" not in source:
      validation.error(
        f'sw.js: CACHE_REVISION must be {revision}; run python3 scripts/update_cache_version.py'
      )
    files = [Path(ref) for ref in refs if ref != './']
    check_runtime_code(ROOT, files + [Path('404.html')])
  except (ValueError, OSError) as error:
    validation.error(str(error))
  return refs


def validate_initial_load_budget(validation: Validation) -> None:
  initial_scripts = [ROOT / name for name in SHELL_SCRIPTS]
  total = sum(path.stat().st_size for path in initial_scripts if path.is_file())
  budget = 140 * 1024
  if total > budget:
    validation.error(
      f'initial local JavaScript is {total} bytes; budget is {budget} bytes '
      '(theme, main, runtime cache, core, common imports and manifest)'
    )
  main_source = (ROOT / 'js/main.js').read_text(encoding='utf-8')
  if re.search(r"^import\s+['\"]\./tools/", main_source, re.MULTILINE):
    validation.error('js/main.js: tool implementations must stay dynamically imported')
  print(f'Initial local JavaScript budget: {total}/{budget} bytes.')


def validate_module_size_budgets(validation: Validation) -> None:
  tool_budget = 80 * 1024
  implementation_budget = 128 * 1024
  tool_paths = sorted((ROOT / 'js' / 'tools').glob('*.js'))
  lib_root = ROOT / 'js' / 'lib'
  worker_root = ROOT / 'js' / 'workers'
  implementation_paths = sorted(lib_root.rglob('*.js')) if lib_root.is_dir() else []
  worker_paths = sorted(worker_root.rglob('*.js')) if worker_root.is_dir() else []

  for path in tool_paths:
    size = path.stat().st_size
    if size > tool_budget:
      validation.error(
        f'{path.relative_to(ROOT)} is {size} bytes; tool module budget is {tool_budget} bytes '
        '(move substantial implementations to js/lib)'
      )
  for path in [*implementation_paths, *worker_paths]:
    size = path.stat().st_size
    if size > implementation_budget:
      validation.error(
        f'{path.relative_to(ROOT)} is {size} bytes; implementation module budget is '
        f'{implementation_budget} bytes (split independently loaded functionality)'
      )
  largest_tool = max((path.stat().st_size for path in tool_paths), default=0)
  print(
    f'Module size budgets: largest tool {largest_tool}/{tool_budget} bytes; '
    f'{len(implementation_paths) + len(worker_paths)} implementation/worker modules checked.'
  )


def validate_http(validation: Validation, base_url: str, refs: list[str]) -> None:
  for ref in refs:
    url = urllib.parse.urljoin(base_url.rstrip('/') + '/', ref.removeprefix('./'))
    for attempt in range(5):
      try:
        with urllib.request.urlopen(url, timeout=5) as response:
          response.read()
          if response.status != 200:
            validation.error(f'HTTP {response.status}: {url}')
        break
      except (urllib.error.URLError, TimeoutError) as error:
        if attempt == 4:
          validation.error(f'HTTP request failed for {url}: {error}')
        else:
          time.sleep(0.2)
  print(f'Checked {len(refs)} app-shell URLs at {base_url}.')


def main() -> int:
  parser = argparse.ArgumentParser()
  parser.add_argument('--base-url', help='Also verify app-shell URLs from a running local server.')
  args = parser.parse_args()

  validation = Validation()
  validate_tools(validation)
  validate_brotli_assets(validation)
  validate_document_assets(validation)
  validate_test_dependencies(validation)
  validate_node_versions(validation)
  validate_playwright_ci(validation)
  validate_workflow_plain_values(validation)
  validate_initial_load_budget(validation)
  validate_module_size_budgets(validation)
  refs = validate_app_shell(validation)
  if args.base_url and not validation.errors:
    validate_http(validation, args.base_url, refs)

  if validation.errors:
    print('\nValidation failed:', file=sys.stderr)
    for error in validation.errors:
      print(f'- {error}', file=sys.stderr)
    return 1
  print('Static validation passed.')
  return 0


if __name__ == '__main__':
  raise SystemExit(main())
