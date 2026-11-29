import { PyVariable } from "../types";

export class PythonInterpreter {
  // Persistent variables store
  private scope: Record<string, any> = {};

  constructor() {
    this.reset();
  }

  public reset() {
    this.scope = {
      // Basic python functions simulated
      "print": (...args: any[]) => {
        const text = args.map(arg => {
          if (arg === null) return "None";
          if (typeof arg === "boolean") return arg ? "True" : "False";
          if (Array.isArray(arg)) return "[" + arg.join(", ") + "]";
          if (typeof arg === "object") return JSON.stringify(arg);
          return String(arg);
        }).join(" ");
        this.stdoutCallback(text);
        return null;
      },
      "len": (val: any) => {
        if (val === undefined || val === null) {
          throw new TypeError("object of type 'NoneType' has no len()");
        }
        if (typeof val === "string" || Array.isArray(val)) {
          return val.length;
        }
        if (typeof val === "object") {
          return Object.keys(val).length;
        }
        throw new TypeError(`object of type '${typeof val}' has no len()`);
      },
      "range": (stopOrStart: number, stop?: number, step: number = 1) => {
        const start = stop === undefined ? 0 : stopOrStart;
        const actualStop = stop === undefined ? stopOrStart : stop;
        const arr: number[] = [];
        if (step > 0) {
          for (let i = start; i < actualStop; i += step) arr.push(i);
        } else if (step < 0) {
          for (let i = start; i > actualStop; i += step) arr.push(i);
        }
        return arr;
      },
      "abs": (val: number) => Math.abs(val),
      "sum": (arr: number[]) => {
        if (!Array.isArray(arr)) throw new TypeError("sum() arg 1 must be an iterable");
        return arr.reduce((acc, v) => acc + v, 0);
      },
      "max": (...args: any[]) => {
        if (args.length === 1 && Array.isArray(args[0])) {
          return Math.max(...args[0]);
        }
        return Math.max(...args);
      },
      "min": (...args: any[]) => {
        if (args.length === 1 && Array.isArray(args[0])) {
          return Math.min(...args[0]);
        }
        return Math.min(...args);
      },
      "str": (v: any) => String(v),
      "int": (v: any) => {
        const parsed = parseInt(v, 10);
        if (isNaN(parsed)) throw new ValueError(`invalid literal for int(): ${v}`);
        return parsed;
      },
      "float": (v: any) => {
        const parsed = parseFloat(v);
        if (isNaN(parsed)) throw new ValueError(`invalid literal for float(): ${v}`);
        return parsed;
      },
      "type": (v: any) => {
        if (v === null) return "<class 'NoneType'>";
        if (typeof v === "number") return Number.isInteger(v) ? "<class 'int'>" : "<class 'float'>";
        if (typeof v === "string") return "<class 'str'>";
        if (Array.isArray(v)) return "<class 'list'>";
        return `<class '${typeof v}'>`;
      },
      "round": (v: number, decimals: number = 0) => {
        const factor = Math.pow(10, decimals);
        return Math.round(v * factor) / factor;
      },
      // Simulated Math libraries
      "math": {
        pi: Math.PI,
        sin: Math.sin,
        cos: Math.cos,
        tan: Math.tan,
        sqrt: Math.sqrt,
        abs: Math.abs,
        log: Math.log,
        log10: Math.log10,
        pow: Math.pow,
      },
      "random": {
        random: () => Math.random(),
        randint: (a: number, b: number) => Math.floor(Math.random() * (b - a + 1)) + a,
        choice: (arr: any[]) => arr[Math.floor(Math.random() * arr.length)],
      },
    };
  }

  private stdoutCallback: (text: string) => void = () => {};
  private stderrCallback: (text: string) => void = () => {};

  public setCallbacks(stdout: (text: string) => void, stderr: (text: string) => void) {
    this.stdoutCallback = stdout;
    this.stderrCallback = stderr;
  }

  /**
   * Retrieves the current user-defined variables
   */
  public getVariables(): PyVariable[] {
    const list: PyVariable[] = [];
    const reserved = ["print", "len", "range", "abs", "sum", "max", "min", "str", "int", "float", "type", "round"];
    for (const key of Object.keys(this.scope)) {
      if (reserved.includes(key)) continue;
      // Also ignore system libraries like random/math
      if (key === "math" || key === "random") continue;

      const val = this.scope[key];
      let typeStr = "NoneType";
      if (val !== null && val !== undefined) {
        if (typeof val === "string") typeStr = "str";
        else if (typeof val === "number") typeStr = Number.isInteger(val) ? "int" : "float";
        else if (typeof val === "boolean") typeStr = "bool";
        else if (Array.isArray(val)) typeStr = "list";
        else if (typeof val === "object") typeStr = "dict";
      }

      let valStr = "";
      if (val === null) valStr = "None";
      else if (val === undefined) valStr = "Undefined";
      else if (typeof val === "string") valStr = `'${val}'`;
      else if (Array.isArray(val)) valStr = "[" + val.map(x => typeof x === 'string' ? `'${x}'` : String(x)).join(", ") + "]";
      else if (typeof val === "object") valStr = JSON.stringify(val);
      else valStr = String(val);

      list.push({
        name: key,
        type: typeStr,
        value: valStr,
        raw: val
      });
    }
    return list;
  }

  /**
   * Runs raw user code line-by-line or expressions
   */
  public execute(code: string): any {
    // Trim empty spaces
    const lines = code.split("\n");
    let result: any = undefined;

    // Direct multi-line execution setup
    // For a highly interactive client python simulator, we write a parser that:
    // 1. Catches standard multi-line loops, lists, assignments, print statements.
    // 2. Maps them into executable JS. Let's do this by safely transpiling valid Python lines.
    
    // We construct a dynamic JS execution block
    // Variables from Python scope are injected into evaluation scope.
    try {
      const transpiledCode = this.transpilePythonToJS(code);
      const evalFunc = new Function("scope", transpiledCode);
      result = evalFunc(this.scope);
      return result;
    } catch (err: any) {
      let pyErrName = "NameError";
      let pyErrMsg = err.message || String(err);

      if (err instanceof ReferenceError) {
        pyErrName = "NameError";
        // format: "x is not defined" -> "name 'x' is not defined"
        const matched = pyErrMsg.match(/(\w+) is not defined/);
        if (matched) {
          pyErrMsg = `name '${matched[1]}' is not defined`;
        }
      } else if (err instanceof TypeError) {
        pyErrName = "TypeError";
      } else if (err instanceof SyntaxError) {
        pyErrName = "SyntaxError";
      } else if (err instanceof ValueError) {
        pyErrName = "ValueError";
      } else if (pyErrMsg.includes("division by zero")) {
        pyErrName = "ZeroDivisionError";
      }
      
      this.stderrCallback(`${pyErrName}: ${pyErrMsg}`);
      throw new Error(`${pyErrName}: ${pyErrMsg}`);
    }
  }

  /**
   * Evaluates a single REPL line
   */
  public evalLine(line: string): void {
    const trimmed = line.trim();
    if (!trimmed) return;

    // Ignore comment
    if (trimmed.startsWith("#")) return;

    try {
      // If it is a standalone expression without prints or assignments, we evaluate and return the output print
      const isAssignment = /^\w+(\s*,\s*\w+)*\s*=[^=]/.test(trimmed);
      const isControlFlow = trimmed.endsWith(":") || trimmed.startsWith("def ") || trimmed.startsWith("for ") || trimmed.startsWith("if ") || trimmed.startsWith("while ");
      const hasPrint = trimmed.startsWith("print");

      const res = this.execute(trimmed);

      if (res !== undefined && !isAssignment && !isControlFlow && !hasPrint) {
        // Output representation of evaluated block
        if (res === null) {
          // Output nothing for None
        } else if (typeof res === "boolean") {
          this.stdoutCallback(res ? "True" : "False");
        } else if (typeof res === "string") {
          this.stdoutCallback(`'${res}'`);
        } else if (Array.isArray(res)) {
          this.stdoutCallback("[" + res.map(x => typeof x === 'string' ? `'${x}'` : String(x)).join(", ") + "]");
        } else if (typeof res === "object") {
          this.stdoutCallback(JSON.stringify(res));
        } else {
          this.stdoutCallback(String(res));
        }
      }
    } catch {
      // Errs are highlighted in the stderrCallback
    }
  }

  /**
   * Helper Transpilation Routine: converts standard simple Python syntax into Javascript statements.
   * Leverages regex substitutions to maintain standard operations (e.g. print, x=5, range, list appending).
   */
  private transpilePythonToJS(pyCode: string): string {
    const lines = pyCode.split("\n");
    const jsLines: string[] = [];

    // First, let's inject local scope variables as variables in standard javascript
    // The scope object is passed as "scope"
    const keys = Object.keys(this.scope);
    for (const k of keys) {
      jsLines.push(`let ${k} = scope.${k};`);
    }

    let i = 0;
    while (i < lines.length) {
      let line = lines[i];
      const trimmed = line.trim();

      // Skip empty or comment lines
      if (!trimmed || trimmed.startsWith("#")) {
        i++;
        continue;
      }

      // Handle simple Python comments on the same line
      const commentIdx = line.indexOf("#");
      if (commentIdx !== -1) {
        // preserve string literals enclosing #
        let before = line.substring(0, commentIdx);
        let quotesDouble = (before.match(/"/g) || []).length;
        let quotesSingle = (before.match(/'/g) || []).length;
        if (quotesDouble % 2 === 0 && quotesSingle % 2 === 0) {
          line = before;
        }
      }

      // Check python simple loop construction: "for i in range(5):"
      const forRangeMatch = line.match(/^\s*for\s+(\w+)\s+in\s+range\(([^)]+)\)\s*:/);
      if (forRangeMatch) {
        const loopVar = forRangeMatch[1];
        const rangeArgs = forRangeMatch[2];
        const indent = line.search(/\S/);

        // Retrieve lines inside the for loop block
        const loopLines: string[] = [];
        let j = i + 1;
        while (j < lines.length) {
          const nextLine = lines[j];
          const nextTrimmed = nextLine.trim();
          if (nextTrimmed) {
            const nextIndent = nextLine.search(/\S/);
            if (nextIndent > indent) {
              loopLines.push(nextLine);
            } else {
              break;
            }
          } else {
            loopLines.push("");
          }
          j++;
        }

        // Generate JS loop representation
        // Range evaluation
        jsLines.push(`
          const _rangeArgs = [${rangeArgs}];
          let _start = 0, _stop = 0, _step = 1;
          if (_rangeArgs.length === 1) {
            _stop = _rangeArgs[0];
          } else if (_rangeArgs.length === 2) {
            _start = _rangeArgs[0];
            _stop = _rangeArgs[1];
          } else if (_rangeArgs.length === 3) {
            _start = _rangeArgs[0];
            _stop = _rangeArgs[1];
            _step = _rangeArgs[2];
          }
          for (let ${loopVar} = _start; _step > 0 ? ${loopVar} < _stop : ${loopVar} > _stop; ${loopVar} += _step) {
            scope.${loopVar} = ${loopVar};
            // Run loop body
            ${this.transpilePythonToJS(loopLines.join("\n"))}
          }
        `);

        i = j; // skip loop body index
        continue;
      }

      // Check Python "if ... :" conditional block structure
      const ifMatch = line.match(/^\s*if\s+([^:]+)\s*:/);
      if (ifMatch) {
        let condition = ifMatch[1];
        // replace python syntax: "and" -> "&&", "or" -> "||", "not" -> "!", "True" -> "true", "False" -> "false", "None" -> "null"
        condition = condition
          .replace(/\band\b/g, "&&")
          .replace(/\bor\b/g, "||")
          .replace(/\bnot\s/g, "!")
          .replace(/\bTrue\b/g, "true")
          .replace(/\bFalse\b/g, "false")
          .replace(/\bNone\b/g, "null");

        const indent = line.search(/\S/);
        const ifLines: string[] = [];
        let j = i + 1;
        while (j < lines.length) {
          const nextLine = lines[j];
          const nextTrimmed = nextLine.trim();
          if (nextTrimmed) {
            const nextIndent = nextLine.search(/\S/);
            if (nextIndent > indent) {
              ifLines.push(nextLine);
            } else {
              break;
            }
          } else {
            ifLines.push("");
          }
          j++;
        }

        jsLines.push(`
          if (${condition}) {
            ${this.transpilePythonToJS(ifLines.join("\n"))}
          }
        `);

        // Check if there is an "else:" block immediately following
        let elseLines: string[] = [];
        if (j < lines.length && lines[j].trim() === "else:") {
          let k = j + 1;
          while (k < lines.length) {
            const nextLine = lines[k];
            const nextTrimmed = nextLine.trim();
            if (nextTrimmed) {
              const nextIndent = nextLine.search(/\S/);
              if (nextIndent > indent) {
                elseLines.push(nextLine);
              } else {
                break;
              }
            } else {
              elseLines.push("");
            }
            k++;
          }
          jsLines.push(`
            else {
              ${this.transpilePythonToJS(elseLines.join("\n"))}
            }
          `);
          j = k;
        }

        i = j;
        continue;
      }

      // General statement mappings:
      let jsStmt = line.trim();

      // List insertions / appending: x.append(v) or x += [v]
      jsStmt = jsStmt.replace(/\.append\(([^)]+)\)/g, ".push($1)");

      // Check python syntax transformations
      jsStmt = jsStmt
        .replace(/\bTrue\b/g, "true")
        .replace(/\bFalse\b/g, "false")
        .replace(/\bNone\b/g, "null");

      // Handle raw integer division: "//" -> let's take Math.floor division
      if (jsStmt.includes("//")) {
        // Simple map of direct division inside line using Math.floor
        jsStmt = jsStmt.replace(/([^/]+)\/\/([^/]+)/g, "Math.floor(($1) / ($2))");
      }

      // If it is assignments like "x = foo", we want to bind back to the scope context
      const assignMatch = jsStmt.match(/^(\w+)\s*=\s*(.+)$/);
      if (assignMatch) {
        const varName = assignMatch[1];
        const valueExpr = assignMatch[2];
        jsLines.push(`${varName} = ${valueExpr};`);
        jsLines.push(`scope.${varName} = ${varName};`);
      } else {
        // Plain statement
        jsLines.push(`${jsStmt};`);
      }

      i++;
    }

    // Sync variables back to the scope container!
    // We write code to loop variables in parent scope and copy them back
    for (const k of keys) {
      jsLines.push(`scope.${k} = ${k};`);
    }

    // Return final value statement
    if (jsLines.length > 0) {
      const lastLine = jsLines[jsLines.length - 1];
      if (!lastLine.startsWith("scope.") && !lastLine.includes("=") && !lastLine.endsWith(";")) {
        jsLines[jsLines.length - 1] = `return ${lastLine};`;
      }
    }

    return jsLines.join("\n");
  }
}

class ValueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValueError";
  }
}
