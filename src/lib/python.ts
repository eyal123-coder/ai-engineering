export interface PythonTest {
  name: string;
  /** ביטוי Python שקורא לפונקציה של הלומד. */
  call: string;
  /** ביטוי Python של התוצאה הנכונה. */
  expected: string;
}

export interface TestResult extends PythonTest {
  passed: boolean;
  got: string;
}

export type Outcome =
  | { kind: 'done'; results: TestResult[]; output: string }
  /** הקוד עצמו לא נטען, למשל שגיאת תחביר. */
  | { kind: 'error'; message: string; output: string }
  | { kind: 'timeout' }
  | { kind: 'crashed' }
  | { kind: 'load-failed' };

/** 'start' נשלח אחרי ש-Python נטען ולפני שהקוד רץ. */
export type WorkerMessage = { kind: 'start' } | Outcome;

export const RUN_LIMIT = 8_000;
const LOAD_LIMIT = 120_000;

let worker: Worker | undefined;

/** מריץ את הקוד והבדיקות ב-Worker. מותרת הרצה אחת בכל פעם. */
export function runPython(
  code: string,
  tests: PythonTest[],
  onState: (state: 'loading' | 'running') => void,
): Promise<Outcome> {
  onState(worker ? 'running' : 'loading');
  const current = (worker ??= new Worker(new URL('./python.worker.ts', import.meta.url), { type: 'module' }));
  return new Promise((resolve) => {
    const finish = (outcome: Outcome) => {
      clearTimeout(timer);
      if (outcome.kind !== 'done' && outcome.kind !== 'error') {
        current.terminate();
        worker = undefined;
      }
      resolve(outcome);
    };
    let timer = setTimeout(() => finish({ kind: 'load-failed' }), LOAD_LIMIT);
    current.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
      if (data.kind !== 'start') return finish(data);
      // הזמן נספר רק מכאן, ולא מתחילת הטעינה.
      clearTimeout(timer);
      timer = setTimeout(() => finish({ kind: 'timeout' }), RUN_LIMIT);
      onState('running');
    };
    current.onerror = (event) => {
      event.preventDefault();
      finish({ kind: 'load-failed' });
    };
    current.postMessage({ code, tests });
  });
}

/** קובץ Python שמריץ את אותן בדיקות במחשב. */
export function localScript(code: string, tests: PythonTest[]): string {
  const cases = tests.map(({ call, expected }) => `    (lambda: ${call}, ${expected}),`).join('\n');
  return `${code.trimEnd()}


tests = [
${cases}
]
for number, (run, expected) in enumerate(tests, 1):
    try:
        got = run()
        print(number, "OK" if got == expected else f"FAIL: got {got!r}, expected {expected!r}")
    except Exception as error:
        print(number, f"FAIL: {type(error).__name__}: {error}")
`;
}
