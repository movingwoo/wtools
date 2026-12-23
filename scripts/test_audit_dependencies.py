import json
import tempfile
import unittest
from pathlib import Path

import audit_dependencies as audit


class DependencyAuditTests(unittest.TestCase):
  def test_audit_covers_both_pinned_dev_dependencies(self):
    pins = audit.collect_pins(audit.load_registry())
    package = json.loads((audit.ROOT / 'tests/package.json').read_text())
    self.assertEqual({pin.package: pin.version for pin in pins}, package['devDependencies'])

  def test_registry_cannot_omit_a_test_package_or_add_runtime_packages(self):
    with tempfile.TemporaryDirectory() as directory:
      path = Path(directory) / 'dependencies.json'
      registry = audit.load_registry()
      path.write_text(json.dumps({**registry, 'cdn': {}}))
      with self.assertRaises(ValueError):
        audit.load_registry(path)
      del registry['tests']['axeCore']
      path.write_text(json.dumps(registry))
      with self.assertRaises(ValueError):
        audit.load_registry(path)

  def test_report_lists_updates_and_current_vulnerabilities(self):
    pins = [audit.PackagePin('example', '1.0.0')]
    latest = {'example': {'version': '2.0.0', 'deprecated': 'maintenance ended'}}
    osv = {('example', '1.0.0'): [{'id': 'OSV-1'}], ('example', '2.0.0'): []}
    github = {('example', '1.0.0'): [], ('example', '2.0.0'): []}
    report, vulnerable = audit.render_report(pins, latest, osv, github)
    self.assertTrue(vulnerable)
    self.assertIn('`example@1.0.0`: OSV-1', report)
    self.assertIn('| `example` | 1.0.0 | 2.0.0 | 알려진 취약점 없음 |', report)
    self.assertIn('maintenance ended', report)

  def test_advisory_labels_merge_both_sources(self):
    labels = audit.advisory_labels(
      [{'id': 'GHSA-one'}],
      [{'ghsa_id': 'GHSA-two'}, {'cve_id': 'CVE-2026-1'}],
    )
    self.assertEqual(labels, ['CVE-2026-1', 'GHSA-one', 'GHSA-two'])


if __name__ == '__main__':
  unittest.main()
