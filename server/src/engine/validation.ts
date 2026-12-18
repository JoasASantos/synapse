import type { Graph } from '../types.ts';
import { runFiles, type RunState } from './reducer.ts';

/** Reject invalid wiring before any tools run. Keep the ancestry for checking parallel writes. */
export function dependencies(graph: Graph) {
  const parents = new Map(graph.nodes.map(n => [n.id, [] as string[]]));
  if (!parents.size || parents.size !== graph.nodes.length) throw new Error('Workflow needs steps with unique IDs');
  for (const { source, target } of graph.edges) {
    if (!parents.has(source) || !parents.has(target)) throw new Error(`Unknown step in connection ${source} → ${target}`);
    parents.get(target)!.push(source);
  }
  const ancestors = new Map<string, Set<string>>();
  const visiting = new Set<string>();
  function visit(id: string): Set<string> {
    if (visiting.has(id)) throw new Error(`Circular dependency at step ${id}`);
    if (ancestors.has(id)) return ancestors.get(id)!;
    visiting.add(id);
    const result = new Set(parents.get(id));
    for (const parent of parents.get(id)!) for (const prev of visit(parent)) result.add(prev);
    visiting.delete(id);
    ancestors.set(id, result);
    return result;
  }
  for (const id of parents.keys()) visit(id);
  return ancestors;
}

export function checkWrites(graph: Graph, state: RunState, ancestors: ReturnType<typeof dependencies>, patch: boolean) {
  const writers = new Map<string, { id: string; content: string | null }[]>();
  for (const { id, type, data } of graph.nodes) {
    if (type !== 'agent') continue;
    const files = runFiles(state, [{ id, outputFormat: data?.outputFormat }], { namedOnly: patch });
    for (const f of files) {
      if (f.partial) continue;
      const path = f.path.replace(/^\.?\//, '');
      const content = f.deleted ? null : f.content;
      const previous = writers.get(path) || [];
      for (const writer of previous) {
        if (writer.content === content || ancestors.get(id)?.has(writer.id) || ancestors.get(writer.id)?.has(id)) continue;
        throw new Error(`Conflicting edits to ${path} by ${writer.id} and ${id}. Assign one writer or connect the steps in order.`);
      }
      previous.push({ id, content });
      writers.set(path, previous);
    }
  }
}

/** No user-supplied strings are interpolated into shell commands. */
export function projectChecks(files: Map<string, string>) {
  if (files.has('package.json')) {
    const pkg = JSON.parse(files.get('package.json')!);
    const checks = ['typecheck', 'lint', 'test', 'build'].filter(k => typeof pkg.scripts?.[k] === 'string');
    if (!checks.length) return [];
    return [files.has('package-lock.json') ? 'npm ci' : 'npm install', ...checks.map(k => 'npm run ' + k)];
  }
  if (files.has('go.mod')) return ['go test ./...', 'go build ./...'];
  if (files.has('Cargo.toml')) return ['cargo check', 'cargo test'];
  if ([...files.keys()].some(name => name.endsWith('.py'))) {
    const commands = ['python -m compileall -q .'];
    if ([...files.keys()].some(name => /(^|\/)(test_.*|.*_test)\.py$/.test(name))) {
      commands.push('python -m pip install pytest' + (files.has('requirements.txt') ? ' -r requirements.txt' : ''), 'python -m pytest');
    }
    return commands;
  }
  return [];
}
