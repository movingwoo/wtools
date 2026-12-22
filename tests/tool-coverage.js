import { TOOL_MANIFESTS } from '../js/tool-manifest.js';

// Count successful UI cases per browser. Engine-only and render sweeps do not
// establish that a tool has a passing input/output case.
export default class ToolCoverage {
  onBegin(config, suite) {
    this.suite = suite;
  }

  onEnd() {
    let missing = false;
    for (const project of this.suite.suites) {
      const covered = new Set();
      for (const test of project.allTests()) {
        const result = test.results.at(-1);
        if (result?.status !== 'passed' || test.expectedStatus !== 'passed') continue;
        for (const { type, description } of result.annotations) {
          if (type === 'tool') covered.add(description);
        }
      }
      const absent = TOOL_MANIFESTS.filter(tool => !covered.has(tool.id));
      console.log(`${project.title} 도구별 입출력 검사 ${TOOL_MANIFESTS.length - absent.length}/${TOOL_MANIFESTS.length}`);
      if (absent.length) {
        console.error('통과한 사례가 없는 도구', absent.map(tool => tool.id).join(', '));
        missing = true;
      }
    }
    if (missing) return { status: 'failed' };
  }
}
