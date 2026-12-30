import type { Outcome, PythonTest, WorkerMessage } from './python';

const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/';

const RUNNER = `
import contextlib, io, json, traceback

def describe(error):
    lines = [f.lineno for f in traceback.extract_tb(error.__traceback__) if f.filename == "solution.py"]
    where = f" (line {lines[-1]})" if lines else ""
    return "".join(traceback.format_exception_only(type(error), error)).strip() + where

def run_tests(code, tests):
    namespace, results, output = {"__name__": "solution"}, [], io.StringIO()
    with contextlib.redirect_stdout(output):
        try:
            exec(compile(code, "solution.py", "exec"), namespace)
        except BaseException as error:
            return json.dumps({"kind": "error", "message": describe(error), "output": output.getvalue()[:2000]})
        for test in json.loads(tests):
            try:
                got = eval(test["call"], namespace)
                passed, shown = bool(got == eval(test["expected"])), repr(got)
            except BaseException as error:
                passed, shown = False, describe(error)
            results.append({**test, "passed": passed, "got": shown[:500]})
    return json.dumps({"kind": "done", "results": results, "output": output.getvalue()[:2000]})
`;

type RunTests = (code: string, tests: string) => string;

interface Pyodide {
  runPython(code: string): unknown;
  globals: { get(name: string): RunTests };
}

const send = (message: WorkerMessage) => postMessage(message);

let runTests: RunTests | undefined;

async function load(): Promise<RunTests> {
  const { loadPyodide } = await import(/* @vite-ignore */ `${PYODIDE}pyodide.mjs`);
  const pyodide: Pyodide = await loadPyodide({ indexURL: PYODIDE });
  pyodide.runPython(RUNNER);
  return pyodide.globals.get('run_tests');
}

onmessage = async ({ data }: MessageEvent<{ code: string; tests: PythonTest[] }>) => {
  try {
    runTests ??= await load();
  } catch {
    send({ kind: 'load-failed' });
    return;
  }
  send({ kind: 'start' });
  try {
    send(JSON.parse(runTests(data.code, JSON.stringify(data.tests))) as Outcome);
  } catch {
    send({ kind: 'crashed' });
  }
};
