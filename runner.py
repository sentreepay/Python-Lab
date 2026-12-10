import contextlib
import json
import sys
import traceback

class Output:
    def __init__(self):
        self.text = ""

    def write(self, value):
        self.text += value[:max(0, 6000 - len(self.text))]
        return len(value)

    def flush(self):
        pass

def execute(code, cases):
    output = Output()
    errors = Output()
    tests = []
    try:
        compiled = compile(code, "solution.py", "exec")
        with contextlib.redirect_stdout(output), contextlib.redirect_stderr(errors):
            scope = {"__name__": "__main__"}
            exec(compiled, scope)
            for args, expected in cases:
                try:
                    # JSON round-trip keeps the original test arguments available for display.
                    value = scope["solve"](*json.loads(json.dumps(args)))
                    actual = repr(value)[:800]
                    passed = bool(value == expected)
                    tests.append(dict(args=args, expected=repr(expected), actual=actual, passed=passed))
                except BaseException:
                    detail = traceback.format_exc(limit=4)[-2000:]
                    tests.append(dict(args=args, expected=repr(expected), actual=detail, passed=False))
    except BaseException:
        errors.write(traceback.format_exc(limit=4)[-4000:])
    return dict(stdout=output.text, error=errors.text, tests=tests)

def payload(raw):
    data = json.loads(raw)
    return json.dumps(execute(data["code"], data["cases"]), ensure_ascii=False)

if __name__ == "__main__":
    raw = sys.stdin.read()
    print(payload(raw))
