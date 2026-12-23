"""Regression cases for the first-party execution and release boundary."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import build_static_release
import runtime_assets
import runtime_code
import validate_static


ROOT = validate_static.ROOT


class RuntimeCodeTests(unittest.TestCase):
  def test_local_modules_reexports_and_worker_entries_are_resolved(self):
    source = """
      const accept = 'image/*';
      import { tool } from '../core.js';
      export { digest } from '../lib/crypto/hash.js';
      await import(`../lib/pki/client.js?retry=${Date.now()}`);
      const worker = new URL('../workers/pki.js', import.meta.url);
      new Worker(worker, { type: 'module' });
      /* A comment after a MIME type must not obscure earlier imports. */
    """
    self.assertEqual(runtime_code.script_refs('js/tools/pki.js', source), {
      'js/core.js', 'js/lib/crypto/hash.js', 'js/lib/pki/client.js', 'js/workers/pki.js',
    })

  def test_connections_and_display_text_are_not_loaders(self):
    source = """
      const example = 'https://example.test/file.js';
      fetch(`https://cloudflare-dns.com/dns-query?name=${domain}`);
      fetch(href, { mode: 'cors', credentials: 'omit', signal });
      fetch(new URL('../../assets/data/brotli-dictionary.bin', import.meta.url));
    """
    self.assertEqual(runtime_code.script_refs('js/tools/network.js', source), set())

  def test_rejects_external_bare_and_computed_executable_sources(self):
    for statement in (
      "import 'https://example.test/a.js';",
      "import /* package */ 'https://example.test/a.js';",
      "import /* lazy */ ('//example.test/a.js');",
      "import { x }\n from '//example.test/a.js';",
      "export * from 'pkg';",
      "export { x } from 'data:text/javascript,code';",
      "import('blob:object');",
      "import(`https://example.test/${name}.js`);",
      "import(location.hash);",
      "import(new URL('https://example.test/a.js'));",
      "import('../../tests/helpers.js');",
      "importScripts('/assets/vendor/lib.js');",
      "new Worker('https://example.test/worker.js');",
      "new window.Worker('https://example.test/worker.js');",
      "new Worker(new URL('//example.test/worker.js', import.meta.url));",
      "const path = new URL('https://example.test/x', import.meta.url); new SharedWorker(path);",
      "navigator.serviceWorker.register('//example.test/sw.js');",
      "document.createElement('script');",
      "h('link', { rel: 'stylesheet', href: url });",
      "WebAssembly.instantiateStreaming(fetch(url));",
      "fetch('https://example.test/module.wasm');",
      "eval(await response.text());",
      "new Function(code);",
      "loadScript(LIB.hash);", "loadCss(url);", "loadModule(vendorUrl('pgp'));",
      "globalThis.WTOOLS_DEPENDENCIES = {};",
    ):
      with self.subTest(statement=statement), self.assertRaises(ValueError):
        runtime_code.script_refs('js/workers/test.js', statement)

  def test_rejects_external_html_loaders_and_relaxed_csp(self):
    original = (ROOT / 'index.html').read_text()
    for change in (
      '<SCRIPT defer SRC = //example.test/code.js></SCRIPT>',
      '<script type="module">import "pkg"</script>',
      '<script src="assets/vendor/test.js"></script>',
      '<link rel="stylesheet" href="https://example.test/s.css">',
      '<link href="//example.test/module.js" rel="modulepreload">',
      '<img src="x" onerror="alert(1)">',
      '<a href="javascript:alert(1)">link</a>',
      '<base href="https://example.test/">',
    ):
      with self.subTest(change=change), self.assertRaises(ValueError):
        runtime_code.SiteHTML(True).feed(original.replace('</head>', change + '</head>'))
    for directive in ("script-src 'self' https:", "worker-src 'self' blob:",
                      "script-src-elem https:", "script-src 'self' 'wasm-unsafe-eval'"):
      with self.subTest(directive=directive), self.assertRaisesRegex(ValueError, 'CSP'):
        runtime_code.SiteHTML(True).feed(original.replace("script-src 'self'", directive))

  def test_site_stylesheet_cannot_load_external_code(self):
    with tempfile.TemporaryDirectory() as directory:
      root = Path(directory)
      path = Path('css/style.css')
      (root / path.parent).mkdir()
      for css in ('@import "https://example.test/a.css"', 'body { background: url(//example.test/a) }'):
        (root / path).write_text(css)
        with self.subTest(css=css), self.assertRaisesRegex(ValueError, 'stylesheet'):
          runtime_code.check_runtime_code(root, [path])


class RuntimeInventoryTests(unittest.TestCase):
  def test_unlisted_code_cannot_hide_in_site_directories(self):
    with tempfile.TemporaryDirectory() as directory:
      root = Path(directory).resolve()
      (root / 'sw.js').write_text("const APP_SHELL = [];\nconst RUNTIME_ASSETS = [];")
      copies = ['vendor/pkg.js', 'assets/vendor/a.js', 'js/lib/vendor/a.js', 'js/lib/example/a.min.js',
                'assets/data/other.wasm', 'js/dependencies.js', 'css/reset.css', 'bundle.js']
      for name in copies:
        path = root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.touch()
      with patch.object(validate_static, 'ROOT', root):
        validation = validate_static.Validation()
        validate_static.validate_app_shell(validation)
      for name in copies:
        self.assertIn(f'disallowed runtime asset: {name}', validation.errors)

  def test_inventory_rejects_unreviewed_paths_and_expressions_before_packaging(self):
    source = (ROOT / 'sw.js').read_text()
    for item in ("'//example.test/a.js'", "'https://example.test/a.js'", "'./assets/vendor/test.mjs'",
                 "'./js/lib/vendor/a.js'", "'./js/lib/third-party/pkg.js'", "'./tests/dependencies.json'",
                 "'./js/../tests/helpers.js'", "'./js/core.js'", '"./other.js"', "...otherAssets"):
      with self.subTest(item=item), self.assertRaises(ValueError):
        runtime_assets.parse_inventory(source.replace('RUNTIME_ASSETS = [', f'RUNTIME_ASSETS = [{item},'))

  def test_inventory_keeps_standard_data_but_excludes_test_code(self):
    files = {path.as_posix() for path in build_static_release.app_shell_files()}
    self.assertTrue(runtime_assets.DATA_FILES <= files)
    self.assertIn('assets/data/figlet/Standard.flf', files)
    self.assertNotIn('js/dependencies.js', files)
    self.assertFalse(any(name.startswith(('tests/', 'scripts/', 'assets/vendor/')) for name in files))

  def test_release_rejects_unreferenced_modules_and_bundles_in_valid_paths(self):
    with tempfile.TemporaryDirectory() as directory:
      root = Path(directory).resolve()
      (root / 'js/lib/test').mkdir(parents=True)
      scripts = ['js/main.js', 'js/theme.js', 'js/lib/test/engine.js', 'sw.js']
      for name in scripts:
        (root / name).touch()
      (root / 'sw.js').write_text(
        "const APP_SHELL = ['./sw.js', './js/theme.js', './js/main.js'];\n"
        "const RUNTIME_ASSETS = ['./js/lib/test/engine.js'];\n")
      with patch.object(build_static_release, 'ROOT', root):
        with self.assertRaisesRegex(ValueError, 'unreferenced'):
          build_static_release.release_files()
        (root / 'js/main.js').write_text("import './lib/test/engine.js';")
        for code in ('/*! Package 1.2.3 */', '// Copyright 2026 Package', 'module.exports = {};',
                     '//# sourceMappingURL=x.map', '/* @license Example */', 'x' * 4097):
          (root / 'js/lib/test/engine.js').write_text(code)
          with self.subTest(code=code[:50]), self.assertRaisesRegex(ValueError, 'bundled'):
            build_static_release.release_files()

  def test_test_pins_still_match_the_lock_file(self):
    with tempfile.TemporaryDirectory() as directory:
      root = Path(directory).resolve()
      (root / 'tests').mkdir()
      for name in ('package.json', 'package-lock.json', 'dependencies.json'):
        (root / 'tests' / name).write_bytes((ROOT / 'tests' / name).read_bytes())
      path = root / 'tests/package-lock.json'
      lock = json.loads(path.read_text())
      lock['packages']['node_modules/axe-core']['integrity'] = 'changed'
      lock['packages']['node_modules/@playwright/test']['license'] = 'changed'
      path.write_text(json.dumps(lock))
      with patch.object(validate_static, 'ROOT', root):
        validation = validate_static.Validation()
        validate_static.validate_test_dependencies(validation)
      self.assertEqual(len(validation.errors), 2)
      self.assertIn('axe-core integrity', ' '.join(validation.errors))
      self.assertIn('@playwright/test license', ' '.join(validation.errors))
