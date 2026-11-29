import React, { useRef, useEffect, useState } from "react";
import { PyFile } from "../types";

interface ThonnyEditorProps {
  activeFile: PyFile | null;
  onChangeContent: (id: string, content: string) => void;
  onCursorChange: (line: number, col: number) => void;
  showLineNumbers: boolean;
}

export const ThonnyEditor: React.FC<ThonnyEditorProps> = ({
  activeFile,
  onChangeContent,
  onCursorChange,
  showLineNumbers,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const highlightRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState("");

  useEffect(() => {
    if (activeFile) {
      setValue(activeFile.content);
    } else {
      setValue("");
    }
  }, [activeFile]);

  // Sync scrolling of textarea and Highlight layer
  const handleScroll = () => {
    if (textareaRef.current && highlightRef.current) {
      highlightRef.current.scrollTop = textareaRef.current.scrollTop;
      highlightRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  // Compute cursor Line : Col coordinates
  const syncCursorAndState = () => {
    if (!textareaRef.current) return;
    const cursorStr = textareaRef.current.value.substring(0, textareaRef.current.selectionStart);
    const cursorLines = cursorStr.split("\n");
    const currentLine = cursorLines.length;
    const currentCol = cursorLines[cursorLines.length - 1].length;
    onCursorChange(currentLine, currentCol);
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setValue(val);
    if (activeFile) {
      onChangeContent(activeFile.id, val);
    }
    syncCursorAndState();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.defaultPrevented) return;

    // Handle tab key insertion (insert 4 spaces)
    if (e.key === "Tab") {
      e.preventDefault();
      const text = textareaRef.current!;
      const selStart = text.selectionStart;
      const selEnd = text.selectionEnd;
      const currentVal = text.value;
      const updatedVal =
        currentVal.substring(0, selStart) + "    " + currentVal.substring(selEnd);
      setValue(updatedVal);
      if (activeFile) {
        onChangeContent(activeFile.id, updatedVal);
      }
      // Put cursor back with updated position
      setTimeout(() => {
        text.selectionStart = text.selectionEnd = selStart + 4;
      }, 0);
    }
  };

  const linesCount = value.split("\n").length;

  /**
   * Complex high fidelity syntax highlighting with Python keywords,
   * variables, functions, strings, comments, and nesting rainbow brackets.
   */
  const renderHighlightedCode = (rawCode: string) => {
    if (!rawCode) return <span className="text-[#000000]">&nbsp;</span>;

    const lines = rawCode.split("\n");
    let globalBracketDepth = 0;

    return lines.map((line, lineIdx) => {
      if (line === "") {
        return <div key={lineIdx} className="h-[18px]">&nbsp;</div>;
      }

      // We tokenize checking for comments or strings first
      // Because within string or comment, rainbow brackets might not be evaluated.
      const tokens: { text: string; type: string; bracketLevel?: number }[] = [];
      let i = 0;
      let buffer = "";

      const keywords = ["def", "import", "for", "if", "else", "elif", "return", "in", "while", "pass", "break", "continue", "and", "or", "not", "as", "from", "try", "except", "class", "lambda", "with", "None", "True", "False"];
      const builtins = ["print", "input", "len", "range", "abs", "sum", "max", "min", "str", "int", "float", "type", "round"];

      const flushBuffer = (type: string) => {
        if (buffer) {
          tokens.push({ text: buffer, type });
          buffer = "";
        }
      };

      while (i < i + 1) {
        if (i >= line.length) {
          flushBuffer("text");
          break;
        }

        const char = line[i];

        // Comment check
        if (char === "#") {
          flushBuffer("text");
          tokens.push({ text: line.substring(i), type: "comment" });
          break;
        }

        // Strings checks
        if (char === '"' || char === "'") {
          flushBuffer("text");
          const quote = char;
          let strVal = quote;
          let j = i + 1;
          while (j < line.length) {
            strVal += line[j];
            if (line[j] === quote && line[j - 1] !== "\\") {
              j++;
              break;
            }
            j++;
          }
          tokens.push({ text: strVal, type: "string" });
          i = j;
          continue;
        }

        // Brackets check (rainbow brackets)
        if (char === "(" || char === "[" || char === "{") {
          flushBuffer("text");
          const level = globalBracketDepth % 3;
          tokens.push({ text: char, type: "bracket-open", bracketLevel: level });
          globalBracketDepth++;
          i++;
          continue;
        }

        if (char === ")" || char === "]" || char === "}") {
          flushBuffer("text");
          globalBracketDepth = Math.max(0, globalBracketDepth - 1);
          const level = globalBracketDepth % 3;
          tokens.push({ text: char, type: "bracket-close", bracketLevel: level });
          i++;
          continue;
        }

        // Word identifier check
        const letterRegex = /[a-zA-Z0-9_]/;
        if (letterRegex.test(char)) {
          buffer += char;
          i++;
          continue;
        }

        // Symbol / default text
        flushBuffer("text");
        tokens.push({ text: char, type: "text" });
        i++;
      }

      // For every token, if type is text or standard word, check if keyword or builtin, or digit
      const formattedTokens = tokens.map((token, tIdx) => {
        if (token.type === "text" || token.type === "word") {
          const tText = token.text;
          if (keywords.includes(tText)) {
            return (
              <span key={tIdx} className="text-[#0000FF] font-bold">
                {tText}
              </span>
            );
          }
          if (builtins.includes(tText)) {
            return (
              <span key={tIdx} className="text-[#800080]" style={{ fontWeight: "600" }}>
                {tText}
              </span>
            );
          }
          if (/^\d+(\.\d+)?$/.test(tText)) {
            return (
              <span key={tIdx} className="text-[#800000]">
                {tText}
              </span>
            );
          }
          return <span key={tIdx} className="text-[#000000]">{tText}</span>;
        }

        if (token.type === "comment") {
          return (
            <span key={tIdx} className="text-[#808080] italic">
              {token.text}
            </span>
          );
        }

        if (token.type === "string") {
          return (
            <span key={tIdx} className="text-[#008000]">
              {token.text}
            </span>
          );
        }

        if (token.type === "bracket-open" || token.type === "bracket-close") {
          // Level 1: Yellow (#FFD700), Level 2: Orchid (#DA70D6), Level 3: Cyan (#17A2B8)
          const colors = ["#FFBC00", "#DA70D6", "#04A7B8"];
          const bracketColor = colors[token.bracketLevel ?? 0];
          return (
            <span key={tIdx} className="font-bold" style={{ color: bracketColor }}>
              {token.text}
            </span>
          );
        }

        return <span key={tIdx}>{token.text}</span>;
      });

      return (
        <div key={lineIdx} className="h-[18px] whitespace-pre">
          {formattedTokens}
        </div>
      );
    });
  };

  return (
    <div className="flex h-full w-full bg-[#fcfcfc] border-x border-[#d8d8d8] select-none relative" id="thonny-editor-wrapper">
      {/* Visual Gutter for Line Numbers */}
      {showLineNumbers && (
        <div
          ref={gutterRef}
          className="w-11 bg-[#e2e2e2] select-none text-right pr-2.5 text-[#767676] font-mono text-[15px] leading-[18px] py-2 overflow-hidden h-full flex-shrink-0"
        >
          {Array.from({ length: linesCount }).map((_, idx) => (
            <div key={idx} className="h-[18px]" id={`line-num-${idx + 1}`}>
              {idx + 1}
            </div>
          ))}
        </div>
      )}

      {/* Main Textarea Overlaid on visual pre highlighted section */}
      <div className="flex-grow h-full relative overflow-hidden">
        {/* Render highlight wrapper */}
        <pre
          ref={highlightRef}
          className="absolute inset-0 p-2 m-0 font-mono text-[13px] leading-[18px] whitespace-pre overflow-hidden pointer-events-none select-none z-0 bg-transparent text-black"
        >
          <code>{renderHighlightedCode(value)}</code>
        </pre>

        {/* User Interactive Textarea */}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={handleTextareaChange}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          onSelect={syncCursorAndState}
          onClick={syncCursorAndState}
          className="absolute inset-0 p-2 m-0 font-mono text-[13px] leading-[18px] whitespace-pre overflow-auto resize-none bg-transparent text-transparent caret-black focus:outline-none z-10 w-full h-full"
          id="active-editor-textarea"
          aria-label="Python editor"
          spellCheck="false"
        />
      </div>
    </div>
  );
};
