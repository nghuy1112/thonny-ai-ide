/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import { PyFile, ShellLine, PyVariable, ExecutionState, PanelsVisibility, LibraryPackage } from "./types";
import { ThonnyToolbar } from "./components/ThonnyToolbar";
import { ThonnyEditor } from "./components/ThonnyEditor";
import { AssistantPane } from "./components/AssistantPane";
import { AI_MODELS, resolveAiModels, type AiModels } from "./aiConfig";
import { askAssistant, copyCode } from "./utils/assistantClient";
import { PythonInterpreter } from "./utils/pythonInterpreter";
import { 
  Play, 
  Square, 
  Terminal, 
  HelpCircle, 
  Info, 
  X, 
  ChevronRight, 
  Check, 
  Plus, 
  FolderOpen, 
  Save, 
  Search, 
  Settings, 
  TrendingUp, 
  User, 
  Cpu, 
  Layers, 
  Moon, 
  Sun, 
  Code
} from "lucide-react";

const DEFAULT_FILES: PyFile[] = [
  { id: "untitled", name: "<untitled>", content: "", path: "", isSaved: true },
];

// Prepopulated packages simulator list
const SIMULATION_PACKAGES: LibraryPackage[] = [
  { name: "numpy", version: "1.24.3", summary: "Fundamental package for scientific computing with Python.", installed: false },
  { name: "matplotlib", version: "3.7.1", summary: "Python 2D plotting library which produces publication quality figures.", installed: false },
  { name: "requests", version: "2.31.0", summary: "Python HTTP for Humans. Clean and simple API requests module.", installed: true },
  { name: "pandas", version: "2.0.2", summary: "Powerful data structures for data analysis, time series, and statistics.", installed: false },
  { name: "scipy", version: "1.10.1", summary: "Scientific Library for Python: mathematics, science, and engineering.", installed: false },
  { name: "beautifulsoup4", version: "4.12.2", summary: "Screen-scraping library designed for rapid turnaround projects.", installed: false }
];

export default function App() {
  // Python interpreter engine setup
  const interpreterRef = useRef<PythonInterpreter>(new PythonInterpreter());

  // Files & Tabs state
  const [files, setFiles] = useState<PyFile[]>(() => {
    try {
      const cached = JSON.parse(localStorage.getItem("thonny_files") || "null");
      if (Array.isArray(cached) && cached.length) return cached;
    } catch {}
    return DEFAULT_FILES;
  });
  const [activeFileId, setActiveFileId] = useState(() => files[0].id);

  // Visual layout configurations
  const [panels, setPanels] = useState<PanelsVisibility>({
    toolbar: true,
    shell: true,
    variables: false,
    assistant: false,
    plotter: false,
    lineNumbers: true,
  });

  // Editor positioning
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 0 });

  // Drag resizing for panels
  const [bottomHeight, setBottomHeight] = useState(145);
  const [sidebarWidth, setSidebarWidth] = useState(345);
  const isDraggingBottomRef = useRef(false);
  const isDraggingSidebarRef = useRef(false);

  // Shell/REPL state
  const [shellHistory, setShellHistory] = useState<ShellLine[]>([
    { id: "h1", type: "system", text: "Python Shell (browser runtime)" }
  ]);
  const [currentShellInput, setCurrentShellInput] = useState("");
  const shellInputRef = useRef<HTMLInputElement>(null);
  const shellBottomRef = useRef<HTMLDivElement>(null);

  // Variables state
  const [variables, setVariables] = useState<PyVariable[]>([]);

  // Debugger simulated line indicator
  const [debugLineHighlight, setDebugLineHighlight] = useState<number | null>(null);

  // Global menu bars state
  const [activeMenu, setActiveMenu] = useState<string | null>(null);

  // Active interpreter device profiles
  const [activeDevice, setActiveDevice] = useState("Python 3 • Browser");
  const [showDeviceDropdown, setShowDeviceDropdown] = useState(false);

  // Dialog/modal frames state
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showManagePackagesModal, setShowManagePackagesModal] = useState(false);
  const [showOptionsModal, setShowOptionsModal] = useState(false);

  // Custom configuration options (Thonny themes & options)
  const [selectedTheme, setSelectedTheme] = useState("Regular UI");
  const [editorFontName, setEditorFontName] = useState("Consolas");
  const [editorFontSize, setEditorFontSize] = useState("13px");

  // Installed simulation packages
  const [customPackages, setCustomPackages] = useState<LibraryPackage[]>(SIMULATION_PACKAGES);
  const [packageSearchInput, setPackageSearchInput] = useState("");
  const [selectedPkg, setSelectedPkg] = useState<LibraryPackage | null>(null);
  const [pkgInstallationLoading, setPkgInstallationLoading] = useState(false);

  // Real-time parsed plotter trace points (from prints containing numbers)
  const [plotterPoints, setPlotterPoints] = useState<number[][]>([]);

  const [lastException, setLastException] = useState<string | null>(null);
  const [assistantFocus, setAssistantFocus] = useState(0);
  const [aiModels, setAiModels] = useState<AiModels>(() => {
    try {
      return resolveAiModels(JSON.parse(localStorage.getItem("thonny_ai_models") || "null"));
    } catch {
      return resolveAiModels();
    }
  });
  const [isStealthActive, setIsStealthActive] = useState(false);
  const [aiShellStatus, setAiShellStatus] = useState<{ text: string; code?: string } | null>(null);
  const stealthRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    localStorage.setItem("thonny_ai_models", JSON.stringify(aiModels));
  }, [aiModels]);

  useEffect(() => {
    if (aiShellStatus?.text !== "finish") return;
    const timer = setTimeout(() => setAiShellStatus(null), 2000);
    return () => clearTimeout(timer);
  }, [aiShellStatus]);

  useEffect(() => () => stealthRequest.current?.abort(), []);

  // Track standard execution state
  const [executionState, setExecutionState] = useState<ExecutionState>("idle");
  const runTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (runTimer.current) clearTimeout(runTimer.current);
  }, []);

  // Local storage caching loop
  useEffect(() => {
    localStorage.setItem("thonny_files", JSON.stringify(files));
  }, [files]);

  // Sync scroll to bot of Shell REPL panel whenever outputs change
  useEffect(() => {
    if (shellBottomRef.current) {
      shellBottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [shellHistory, aiShellStatus]);

  // Hook up Python Interpreter to output handlers
  useEffect(() => {
    const handleStdout = (text: string) => {
      // Append stdout text to history log
      setShellHistory(prev => [...prev, { id: Math.random().toString(), type: "stdout", text }]);

      // Check if this stdout line consists of numbers (space-delimited numerical values)
      // If it matches numbers, parse them dynamically and feed into plotter dataset
      const numericParts = text.trim().split(/\s+/).map(Number);
      const allValidNumbers = numericParts.length > 0 && numericParts.every(n => !isNaN(n));
      
      if (allValidNumbers) {
        setPlotterPoints(prev => [...prev, numericParts]);
      }
    };

    const handleStderr = (text: string) => {
      setShellHistory(prev => [...prev, { id: Math.random().toString(), type: "stderr", text }]);
      // Store last error for Assistant
      setLastException(text);
    };

    interpreterRef.current.setCallbacks(handleStdout, handleStderr);
    // Grab initial default variable list from interpreter
    setVariables(interpreterRef.current.getVariables());
  }, []);

  useEffect(() => {
    const activeFile = files.find(f => f.id === activeFileId);
    if (activeFile) {
      const unsavedMark = activeFile.isSaved ? "" : " *";
      document.title = `Thonny - ${activeFile.name}${unsavedMark}`;
    } else {
      document.title = "Thonny";
    }
  }, [files, activeFileId]);

  // Dynamic sizing handlers for pane dividers
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDraggingBottomRef.current) {
        // Bottom divider resizing
        const totalHeight = window.innerHeight;
        const newHeight = totalHeight - e.clientY - 22; // factoring in status bar height
        if (newHeight > 50 && newHeight < totalHeight - 150) {
          setBottomHeight(newHeight);
        }
      }
      if (isDraggingSidebarRef.current) {
        // Right sidebar width resizing
        const totalWidth = window.innerWidth;
        const newWidth = totalWidth - e.clientX;
        if (newWidth > 150 && newWidth < totalWidth - 300) {
          setSidebarWidth(newWidth);
        }
      }
    };

    const handleMouseUp = () => {
      isDraggingBottomRef.current = false;
      isDraggingSidebarRef.current = false;
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, []);

  // Active Python File Object helper
  const activeFile = files.find(f => f.id === activeFileId) || null;

  // File system interactions
  const handleNewFile = () => {
    const newId = `file-${Math.random().toString(36).substr(2, 9)}`;
    const newFile: PyFile = {
      id: newId,
      name: "<untitled>",
      content: "",
      path: `C:\\Users\\ThonnyUser\\Documents\\untitled-${files.length + 1}.py`,
      isSaved: false
    };
    setFiles(prev => [...prev, newFile]);
    setActiveFileId(newId);
    setShellHistory(prev => [...prev, { id: Math.random().toString(), type: "system", text: `>>> Created new unsaved tab ${newFile.name}` }]);
  };

  const handleOpenFileDummy = () => {
    // Standard mock triggers to make the app interactive & realistic
    const mockFileContents = [
      `# Prime Number Finder\ndef is_prime(num):\n    if num < 2:\n        return False\n    for i in range(2, num):\n        if num % i == 0:\n            return False\n    return True\n\nprint("Primes under 30:")\nfor n in range(30):\n    if is_prime(n):\n        print(n)\n`,
      `# List Operations Demo\nwords = ["Thonny", "Vite", "React", "AI", "Assistant"]\nprint("Words array:")\nprint(words)\n\n# Append another item\nwords.append("Python")\n\n# Find lengths of each word\nprint("Length analysis:")\nfor w in words:\n    print(w, len(w))\n`,
      `# Math coordinates calculator\nprint("Generating grid parameters:")\nfor x in range(1, 10):\n    y = x * 2 + 15\n    print(x, y)\n`
    ];

    const randomIndex = Math.floor(Math.random() * mockFileContents.length);
    const mockNames = ["primes.py", "words_demo.py", "coords_calculator.py"];
    const selectedName = mockNames[randomIndex];

    const fileExists = files.find(f => f.name === selectedName);
    if (fileExists) {
      setActiveFileId(fileExists.id);
      return;
    }

    const openId = `open-${Math.random().toString(36).substr(2, 9)}`;
    const newOpened: PyFile = {
      id: openId,
      name: selectedName,
      content: mockFileContents[randomIndex],
      path: `C:\\Users\\ThonnyUser\\Documents\\${selectedName}`,
      isSaved: true
    };

    setFiles(prev => [...prev, newOpened]);
    setActiveFileId(openId);
    setShellHistory(prev => [...prev, { id: Math.random().toString(), type: "system", text: `>>> Opened ${selectedName} from disk.` }]);
  };

  const handleSaveFile = () => {
    if (!activeFile) return;
    setFiles(prev => prev.map(f => {
      if (f.id === activeFileId) {
        return { ...f, isSaved: true };
      }
      return f;
    }));
    setShellHistory(prev => [...prev, { id: Math.random().toString(), type: "system", text: `>>> Tab ${activeFile.name} successfully saved to disk.` }]);
  };

  const handleSaveAsFile = () => {
    if (!activeFile) return;
    const inputName = prompt("Enter new filename to Save As:", activeFile.name);
    if (!inputName) return;
    const parsedName = inputName.endsWith(".py") ? inputName : `${inputName}.py`;

    setFiles(prev => prev.map(f => {
      if (f.id === activeFileId) {
        return { 
          ...f, 
          name: parsedName, 
          path: `C:\\Users\\ThonnyUser\\Documents\\${parsedName}`, 
          isSaved: true 
        };
      }
      return f;
    }));
  };

  const handleCloseTab = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const targeted = files.find(f => f.id === id);
    if (targeted && !targeted.isSaved) {
      const confirmSave = window.confirm(`Save changes to ${targeted.name}?`);
      if (confirmSave) {
        handleSaveFile();
      }
    }

    const updated = files.filter(f => f.id !== id);
    setFiles(updated);
    if (activeFileId === id && updated.length > 0) {
      setActiveFileId(updated[updated.length - 1].id);
    }
  };

  const handleEditorContentChange = (id: string, content: string) => {
    setFiles(prev => prev.map(f => {
      if (f.id === id) {
        return { ...f, content, isSaved: false };
      }
      return f;
    }));
  };

  // Python Code running simulation hooks
  const handleRunCurrentScript = () => {
    if (!activeFile || runTimer.current) return;
    setExecutionState("running");
    setDebugLineHighlight(null);
    setPlotterPoints([]); // clear previous plot points
    setLastException(null);

    // Dynamic shell visual sequence mimicking real Thonny behavior
    setShellHistory(prev => [
      ...prev,
      { id: Math.random().toString(), type: "input", text: `%Run ${activeFile.name}` }
    ]);

    // Fast-loading interactive timeout to evaluate python
    runTimer.current = setTimeout(() => {
      runTimer.current = null;
      try {
        interpreterRef.current.reset();
        interpreterRef.current.execute(activeFile.content);
        setVariables(interpreterRef.current.getVariables());
      } catch (err: any) {
        console.warn("Python execution exception caught.");
      } finally {
        setExecutionState("idle");
      }
    }, 450);
  };

  const handleDebugCurrentScript = () => {
    if (!activeFile || executionState !== "idle") return;
    interpreterRef.current.reset();
    setVariables(interpreterRef.current.getVariables());
    setLastException(null);
    setExecutionState("debugging");
    setDebugLineHighlight(1);
  };

  const handleStepOver = () => {
    if (executionState !== "debugging" || !activeFile) return;
    const lines = activeFile.content.split("\n").length;
    let nextLine = (debugLineHighlight ?? 1) + 1;
    if (nextLine > lines) {
      // Completed last line, wrap up simulation execution
      setDebugLineHighlight(null);
      setExecutionState("idle");
      // execute code fully to bind variable results
      try {
        interpreterRef.current.execute(activeFile.content);
        setVariables(interpreterRef.current.getVariables());
      } catch {}
      setShellHistory(prev => [...prev, { id: Math.random().toString(), type: "system", text: ">>> Debug session finished successfully." }]);
    } else {
      setDebugLineHighlight(nextLine);
      // incrementally update variable scope for visual teaching feedback
      const partialCode = activeFile.content.split("\n").slice(0, nextLine - 1).join("\n");
      try {
        interpreterRef.current.reset();
        interpreterRef.current.execute(partialCode);
        setVariables(interpreterRef.current.getVariables());
      } catch {}
    }
  };

  const handleStepInto = () => {
    // Simply step like standard over in simple simulation
    handleStepOver();
  };

  const handleStepOut = () => {
    // exit debugging gracefully
    setDebugLineHighlight(null);
    setExecutionState("idle");
    try {
      interpreterRef.current.reset();
      interpreterRef.current.execute(activeFile?.content || "");
      setVariables(interpreterRef.current.getVariables());
    } catch {}
    setShellHistory(prev => [...prev, { id: Math.random().toString(), type: "system", text: ">>> Stepped out from functions. Script fully executed." }]);
  };

  const handleResume = () => {
    // run entire remaining script
    setDebugLineHighlight(null);
    setExecutionState("idle");
    try {
      interpreterRef.current.reset();
      interpreterRef.current.execute(activeFile?.content || "");
      setVariables(interpreterRef.current.getVariables());
    } catch {}
  };

  const handleStopExecution = () => {
    if (stealthRequest.current && executionState === "idle") {
      stealthRequest.current.abort();
      return;
    }
    if (runTimer.current) {
      clearTimeout(runTimer.current);
      runTimer.current = null;
    }
    setExecutionState("idle");
    setDebugLineHighlight(null);
    setShellHistory(prev => [
      ...prev,
      { id: Math.random().toString(), type: "system", text: ">>> Script interrupted. KeyboardInterrupt" }
    ]);
  };

  // Interactive Live Python Shell evaluate loop
  const handleShellSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const command = currentShellInput.trim();
    if (!command) return;

    // Append raw input line to REPL log
    setShellHistory(prev => [
      ...prev,
      { id: Math.random().toString(), type: "input", text: command }
    ]);

    // Evaluate
    try {
      interpreterRef.current.evalLine(command);
      setVariables(interpreterRef.current.getVariables());
    } catch (err) {
      // standard handled in stderr
    }

    setCurrentShellInput("");
  };

  const copyStealthCode = async (code: string) => {
    try {
      await copyCode(code);
      setAiShellStatus({ text: "finish" });
    } catch {
      setAiShellStatus({ text: "Clipboard chưa khả dụng.", code });
    }
  };

  const handleStealthAIAgent = async () => {
    if (stealthRequest.current || !activeFile) return;
    const controller = new AbortController();
    stealthRequest.current = controller;
    setIsStealthActive(true);
    setAiShellStatus(null);
    try {
      const result = await askAssistant({ action: "stealth", code: activeFile.content, models: aiModels }, controller.signal);
      if (controller.signal.aborted) return;
      await copyStealthCode(result.text);
      setPanels(previous => ({ ...previous, shell: true }));
    } catch (error) {
      if (!controller.signal.aborted) {
        const text = error instanceof Error ? error.message : "Không nhận được kết quả AI.";
        setAiShellStatus({ text });
        setPanels(previous => ({ ...previous, shell: true }));
      }
    } finally {
      stealthRequest.current = null;
      setIsStealthActive(false);
    }
  };

  const toggleAssistant = () => {
    if (panels.assistant && document.activeElement?.closest("#assistant-educator-pane")) {
      document.getElementById("active-editor-textarea")?.focus();
    }
    setPanels(previous => ({ ...previous, assistant: !previous.assistant }));
    setAssistantFocus(previous => previous + 1);
    setActiveMenu(null);
  };

  // Toggle dropdown helpers
  const handleMenuClick = (menuName: string) => {
    if (activeMenu === menuName) {
      setActiveMenu(null);
    } else {
      setActiveMenu(menuName);
    }
  };

  const handleTogglePanel = (panelKey: keyof PanelsVisibility) => {
    setPanels(prev => ({ ...prev, [panelKey]: !prev[panelKey] }));
    setActiveMenu(null);
  };

  // Package Simulator Installer
  const handleInstallPackage = (pkgName: string) => {
    setPkgInstallationLoading(true);
    setTimeout(() => {
      setCustomPackages(prev => prev.map(p => {
        if (p.name === pkgName) {
          return { ...p, installed: true };
        }
        return p;
      }));
      setPkgInstallationLoading(false);
      setSelectedPkg(prev => prev ? { ...prev, installed: true } : null);
      setShellHistory(prev => [
        ...prev,
        { id: Math.random().toString(), type: "system", text: `>>> pip install ${pkgName} successfully completed.` },
        { id: Math.random().toString(), type: "system", text: `Added package ${pkgName} configuration to simulated python workspace.` }
      ]);
    }, 1500);
  };

  const handleUninstallPackage = (pkgName: string) => {
    setCustomPackages(prev => prev.map(p => {
      if (p.name === pkgName) {
        return { ...p, installed: false };
      }
      return p;
    }));
    setSelectedPkg(prev => prev ? { ...prev, installed: false } : null);
    setShellHistory(prev => [
      ...prev,
      { id: Math.random().toString(), type: "system", text: `>>> pip uninstall ${pkgName} completed.` }
    ]);
  };

  const globalKeys = useRef<(event: KeyboardEvent) => void>(() => {});
  globalKeys.current = event => {
    if (event.defaultPrevented || event.isComposing) return;
    const key = event.key.toLowerCase();
    let action: (() => void) | undefined;
    if ((event.ctrlKey && key === "l") || (event.altKey && event.code === "KeyA")) action = toggleAssistant;
    else if (event.altKey && event.code === "KeyS") action = handleStealthAIAgent;
    else if (event.ctrlKey && key === "n") action = handleNewFile;
    else if (event.ctrlKey && key === "o") action = handleOpenFileDummy;
    else if (event.ctrlKey && key === "s") action = event.shiftKey ? handleSaveAsFile : handleSaveFile;
    else if (event.ctrlKey && key === "f2") action = handleStopExecution;
    else if (key === "f5") action = event.ctrlKey ? handleDebugCurrentScript : handleRunCurrentScript;
    else if (executionState === "debugging" && key === "f6") action = handleStepOver;
    else if (executionState === "debugging" && key === "f7") action = handleStepInto;
    else if (executionState === "debugging" && key === "f8") action = handleStepOut;
    else if (executionState === "debugging" && key === "f9") action = handleResume;
    else if (key === "escape") {
      setActiveMenu(null);
      setShowDeviceDropdown(false);
    }
    if (action) {
      event.preventDefault();
      if (!event.repeat) action();
    }
  };

  useEffect(() => {
    const handleGlobalKey = (event: KeyboardEvent) => globalKeys.current(event);
    window.addEventListener("keydown", handleGlobalKey);
    return () => window.removeEventListener("keydown", handleGlobalKey);
  }, []);

  // Options panel save changes
  const handleSaveOptions = () => {
    setShowOptionsModal(false);
    setShellHistory(prev => [
      ...prev,
      { id: Math.random().toString(), type: "system", text: `>>> Interface settings updated successfully.` }
    ]);
  };

  // Plotter Dynamic Math graph calculations
  const renderPlotterCurves = () => {
    if (plotterPoints.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center h-full text-[#888888] select-none text-[12px]">
          <TrendingUp className="w-8 h-8 mb-1.5 opacity-50" />
          <span>No plotting data sequence captured.</span>
          <span className="text-[10px] mt-0.5 opacity-80 text-center px-4">
            Print numerical values in your script (e.g. <code>print(y)</code>) or run <code>plotter_demo.py</code> to draw waves!
          </span>
        </div>
      );
    }

    // Capture boundary sizes
    const width = 500;
    const height = 200;
    const padding = 25;

    // Detect maximum dimensions
    const flatPoints = plotterPoints.flat();
    const maxVal = flatPoints.length > 0 ? Math.max(...flatPoints) : 100;
    const minVal = flatPoints.length > 0 ? Math.min(...flatPoints) : -100;
    const range = maxVal - minVal === 0 ? 1 : maxVal - minVal;

    // We can support plotting multiple lines if prints contained multiple space-separated numbers (e.g. print(s_val, c_val))
    // We group values by columns
    const columnsCount = plotterPoints[0].length;
    let paths: string[] = Array.from({ length: columnsCount }).map(() => "");

    const getX = (index: number) => {
      if (plotterPoints.length <= 1) return padding;
      return padding + (index / (plotterPoints.length - 1)) * (width - padding * 2);
    };

    const getY = (val: number) => {
      // Scale from values range into visual viewport bounds
      const ratio = (val - minVal) / range;
      // Invert Y in SVG so high values are up top
      return height - padding - ratio * (height - padding * 2);
    };

    // Construct paths using simple line segments
    for (let c = 0; c < columnsCount; c++) {
      let d = "";
      for (let p = 0; p < plotterPoints.length; p++) {
        const xCoord = getX(p);
        const yCoord = getY(plotterPoints[p][c] || 0);
        if (p === 0) {
          d += `M ${xCoord} ${yCoord}`;
        } else {
          d += ` L ${xCoord} ${yCoord}`;
        }
      }
      paths[c] = d;
    }

    const strokeColors = ["#0000FF", "#D32F2F", "#2CA02C", "#FF9800"];

    return (
      <div className="w-full h-full flex flex-col p-2 select-none relative">
        <div className="flex items-center justify-between text-[11px] text-[#555555] border-b border-[#DCDCDC] pb-1 font-mono flex-shrink-0">
          <span>Real-time Plotter Stream ({plotterPoints.length} updates)</span>
          <button 
            onClick={() => setPlotterPoints([])}
            className="text-[10px] hover:bg-[#E5E5E5] px-1.5 py-0.5 rounded border border-[#C0C0C0] cursor-pointer"
          >
            Clear Waves
          </button>
        </div>

        <div className="flex-grow flex items-center justify-center min-h-0 relative">
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full max-h-[170px]">
            {/* Grid background rails */}
            <line x1={padding} y1={height/2} x2={width - padding} y2={height/2} stroke="#E5E5E5" strokeDasharray="3 3" />
            <line x1={padding} y1={padding} x2={width - padding} y2={padding} stroke="#F0F0F0" />
            <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#F0F0F0" />
            
            {/* Axis Labels */}
            <text x={2} y={padding + 4} fill="#888888" fontSize="9" fontFamily="monospace">{maxVal}</text>
            <text x={2} y={height/2 + 3} fill="#888888" fontSize="9" fontFamily="monospace">{(maxVal+minVal)/2}</text>
            <text x={2} y={height - padding + 3} fill="#888888" fontSize="9" fontFamily="monospace">{minVal}</text>

            <line x1={padding} y1={padding} x2={padding} y2={height - padding} stroke="#DCDCDC" />

            {/* Generated trace lines */}
            {paths.map((pathString, cIdx) => (
              <path
                key={cIdx}
                d={pathString}
                fill="none"
                stroke={strokeColors[cIdx % strokeColors.length]}
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </svg>
        </div>
      </div>
    );
  };

  return (
    <div className="h-screen w-screen bg-[#F0F0F0] text-[#333333] flex flex-col font-sans select-none overflow-hidden relative">
      
      {/* 2. WINDOWS CLASSIC MENU BAR */}
      <div 
        className="h-[22px] bg-white flex items-center px-1 select-none text-[12px] relative z-40 shrink-0"
        id="thonny-classic-menu-bar"
      >
        <div className="flex items-center gap-1">
          {/* File Menu */}
          <div className="relative">
            <button 
              onClick={() => handleMenuClick("file")}
              className={`px-3 py-0.5 rounded hover:bg-[#D4D4D4] hover:text-[#000000] cursor-pointer ${activeMenu === "file" ? "bg-[#D4D4D4]" : ""}`}
              id="menu-btn-file"
            >
              File
            </button>
            {activeMenu === "file" && (
              <div className="absolute left-0 mt-0.5 w-[210px] bg-white border border-[#A0A0A0] shadow-md py-1 flex flex-col z-50 text-[11px] leading-[15px]" id="dropdown-file">
                <button onClick={() => { handleNewFile(); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer">
                  <span>New</span><span className="text-[#888888] hover:text-white">Ctrl+N</span>
                </button>
                <button onClick={() => { handleOpenFileDummy(); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer">
                  <span>Open...</span><span className="text-[#888888] hover:text-white">Ctrl+O</span>
                </button>
                <button onClick={() => { handleCloseTab(activeFileId); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer" disabled={!activeFile}>
                  <span>Close</span><span className="text-[#888888] hover:text-white">Ctrl+W</span>
                </button>
                <span className="h-[1px] bg-[#E0E0E0] my-1"></span>
                <button onClick={() => { handleSaveFile(); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer" disabled={!activeFile}>
                  <span>Save</span><span className="text-[#888888] hover:text-white">Ctrl+S</span>
                </button>
                <button onClick={() => { handleSaveAsFile(); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer" disabled={!activeFile}>
                  <span>Save as...</span><span className="text-[#888888] hover:text-white">Ctrl+Shift+S</span>
                </button>
                <span className="h-[1px] bg-[#E0E0E0] my-1"></span>
                <button onClick={() => { alert("Print dialog simulation"); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer">
                  <span>Print...</span><span className="text-[#888888] hover:text-white">Ctrl+P</span>
                </button>
                <span className="h-[1px] bg-[#E0E0E0] my-1"></span>
                <button onClick={() => { if (confirm("Exit Thonny simulation?")) window.close(); }} className="px-4 py-1.5 hover:bg-[#D32F2F] hover:text-white text-left cursor-pointer">
                  Exit
                </button>
              </div>
            )}
          </div>

          {/* Edit Menu */}
          <div className="relative">
            <button 
              onClick={() => handleMenuClick("edit")}
              className={`px-3 py-0.5 rounded hover:bg-[#D4D4D4] cursor-pointer ${activeMenu === "edit" ? "bg-[#D4D4D4]" : ""}`}
              id="menu-btn-edit"
            >
              Edit
            </button>
            {activeMenu === "edit" && (
              <div className="absolute left-0 mt-0.5 w-[200px] bg-white border border-[#A0A0A0] shadow-md py-1 flex flex-col z-50 text-[11px]" id="dropdown-edit">
                <button onClick={() => { setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer">
                  <span>Undo</span><span className="text-[#888888]">Ctrl+Z</span>
                </button>
                <button onClick={() => { setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer">
                  <span>Redo</span><span className="text-[#888888]">Ctrl+Y</span>
                </button>
                <span className="h-[1px] bg-[#E0E0E0] my-1"></span>
                <button onClick={() => { setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer">
                  <span>Cut</span><span className="text-[#888888]">Ctrl+X</span>
                </button>
                <button onClick={() => { setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer">
                  <span>Copy</span><span className="text-[#888888]">Ctrl+C</span>
                </button>
                <button onClick={() => { setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer">
                  <span>Paste</span><span className="text-[#888888]">Ctrl+V</span>
                </button>
                <span className="h-[1px] bg-[#E0E0E0] my-1"></span>
                <button onClick={() => { setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer">
                  <span>Select all</span><span className="text-[#888888]">Ctrl+A</span>
                </button>
                <button 
                  onClick={() => { 
                    if (activeFile) {
                      const updated = activeFile.content.split("\n").map(l => l.startsWith("#") ? l.substring(1) : `#${l}`).join("\n");
                      handleEditorContentChange(activeFile.id, updated);
                    }
                    setActiveMenu(null); 
                  }} 
                  className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer"
                >
                  <span>Comment/Uncomment</span><span className="text-[#888888]">Ctrl+3</span>
                </button>
              </div>
            )}
          </div>

          {/* View Menu */}
          <div className="relative">
            <button 
              onClick={() => handleMenuClick("view")}
              className={`px-3 py-0.5 rounded hover:bg-[#D4D4D4] cursor-pointer ${activeMenu === "view" ? "bg-[#D4D4D4]" : ""}`}
              id="menu-btn-view"
            >
              View
            </button>
            {activeMenu === "view" && (
              <div className="absolute left-0 mt-0.5 w-[210px] bg-white border border-[#A0A0A0] shadow-md py-1 flex flex-col z-50 text-[11px]" id="dropdown-view">
                <button onClick={() => handleTogglePanel("toolbar")} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex items-center gap-2 cursor-pointer">
                  <span className="w-3 flex items-center justify-center font-bold text-sm">{panels.toolbar ? <Check className="w-3.5 h-3.5"/> : ""}</span>
                  <span>Toolbar</span>
                </button>
                <button onClick={() => handleTogglePanel("shell")} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex items-center gap-2 cursor-pointer">
                  <span className="w-3 flex items-center justify-center font-bold text-sm">{panels.shell ? <Check className="w-3.5 h-3.5"/> : ""}</span>
                  <span>Shell</span>
                </button>
                <button onClick={() => handleTogglePanel("variables")} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex items-center gap-2 cursor-pointer">
                  <span className="w-3 flex items-center justify-center font-bold text-sm">{panels.variables ? <Check className="w-3.5 h-3.5"/> : ""}</span>
                  <span>Variables</span>
                </button>
                <button onClick={() => handleTogglePanel("plotter")} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex items-center gap-2 cursor-pointer">
                  <span className="w-3 flex items-center justify-center font-bold text-sm">{panels.plotter ? <Check className="w-3.5 h-3.5"/> : ""}</span>
                  <span>Plotter</span>
                </button>
                <button onClick={() => handleTogglePanel("lineNumbers")} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex items-center gap-2 cursor-pointer">
                  <span className="w-3 flex items-center justify-center font-bold text-sm">{panels.lineNumbers ? <Check className="w-3.5 h-3.5"/> : ""}</span>
                  <span>Line Numbers</span>
                </button>
                <button onClick={toggleAssistant} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex items-center justify-between cursor-pointer">
                  <span>Assistant</span><span>Ctrl+L</span>
                </button>
              </div>
            )}
          </div>

          {/* Run Menu */}
          <div className="relative">
            <button 
              onClick={() => handleMenuClick("run")}
              className={`px-3 py-0.5 rounded hover:bg-[#D4D4D4] cursor-pointer ${activeMenu === "run" ? "bg-[#D4D4D4]" : ""}`}
              id="menu-btn-run"
            >
              Run
            </button>
            {activeMenu === "run" && (
              <div className="absolute left-0 mt-0.5 w-[220px] bg-white border border-[#A0A0A0] shadow-md py-1 flex flex-col z-50 text-[11px]" id="dropdown-run">
                <button onClick={() => { handleRunCurrentScript(); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer">
                  <span>Run current script</span><span className="text-[#888888]">F5</span>
                </button>
                <button onClick={() => { void handleStealthAIAgent(); setActiveMenu(null); }} disabled={isStealthActive || !activeFile} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer disabled:opacity-50">
                  <span>Run with AI</span><span>Alt+S</span>
                </button>
                <button onClick={() => { handleDebugCurrentScript(); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer">
                  <span>Debug current script</span><span className="text-[#888888]">Ctrl+F5</span>
                </button>
                <span className="h-[1px] bg-[#E0E0E0] my-1"></span>
                <button onClick={() => { handleStepOver(); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer" disabled={executionState !== "debugging"}>
                  <span>Step over</span><span className="text-[#888888]">F6</span>
                </button>
                <button onClick={() => { handleStepInto(); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer" disabled={executionState !== "debugging"}>
                  <span>Step into</span><span className="text-[#888888]">F7</span>
                </button>
                <button onClick={() => { handleStepOut(); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer" disabled={executionState !== "debugging"}>
                  <span>Step out</span><span className="text-[#888888]">F8</span>
                </button>
                <button onClick={() => { handleResume(); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer" disabled={executionState !== "debugging"}>
                  <span>Resume</span><span className="text-[#888888]">F9</span>
                </button>
                <span className="h-[1px] bg-[#E0E0E0] my-1"></span>
                <button onClick={() => { handleStopExecution(); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between cursor-pointer">
                  <span>Stop/Restart</span><span className="text-[#888888]">Ctrl+F2</span>
                </button>
              </div>
            )}
          </div>

          {/* Tools Menu */}
          <div className="relative">
            <button 
              onClick={() => handleMenuClick("tools")}
              className={`px-3 py-0.5 rounded hover:bg-[#D4D4D4] cursor-pointer ${activeMenu === "tools" ? "bg-[#D4D4D4]" : ""}`}
              id="menu-btn-tools"
            >
              Tools
            </button>
            {activeMenu === "tools" && (
              <div className="absolute left-0 mt-0.5 w-[240px] bg-white border border-[#A0A0A0] shadow-md py-1 flex flex-col z-50 text-[11px]" id="dropdown-tools">
                <button onClick={() => { setShowManagePackagesModal(true); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left cursor-pointer">
                  Manage packages...
                </button>
                <span className="h-[1px] bg-[#E0E0E0] my-1"></span>
                <button onClick={() => { alert("Opening Thonny program folder simulation."); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left cursor-pointer">
                  Open Thonny program folder
                </button>
                <button onClick={() => { alert("Opening Thonny data folder simulation."); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left cursor-pointer">
                  Open Thonny data folder
                </button>
                <span className="h-[1px] bg-[#E0E0E0] my-1"></span>
                <button onClick={() => { setShowOptionsModal(true); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left cursor-pointer">
                  Options...
                </button>
              </div>
            )}
          </div>

          {/* Device Menu (Grayed text) */}
          <div className="relative">
            <button 
              disabled 
              className="px-3 py-0.5 text-[#A0A0A0] cursor-default bg-transparent font-sans"
              id="menu-btn-device"
            >
              Device
            </button>
          </div>

          {/* Window Menu */}
          <div className="relative">
            <button 
              onClick={() => handleMenuClick("window")}
              className={`px-3 py-0.5 rounded hover:bg-[#D4D4D4] cursor-pointer ${activeMenu === "window" ? "bg-[#D4D4D4]" : ""}`}
              id="menu-btn-window"
            >
              Window
            </button>
            {activeMenu === "window" && (
              <div className="absolute left-0 mt-0.5 w-[140px] bg-white border border-[#A0A0A0] shadow-md py-1 flex flex-col z-50 text-[11px]" id="dropdown-window">
                <button onClick={() => { alert("Minimize command"); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left cursor-pointer">
                  Minimize
                </button>
                <button onClick={() => { alert("Zoom command"); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left cursor-pointer">
                  Zoom
                </button>
              </div>
            )}
          </div>

          {/* Help Menu */}
          <div className="relative">
            <button 
              onClick={() => handleMenuClick("help")}
              className={`px-3 py-0.5 rounded hover:bg-[#D4D4D4] cursor-pointer ${activeMenu === "help" ? "bg-[#D4D4D4]" : ""}`}
              id="menu-btn-help"
            >
              Help
            </button>
            {activeMenu === "help" && (
              <div className="absolute left-0 mt-0.5 w-[160px] bg-white border border-[#A0A0A0] shadow-md py-1 flex flex-col z-50 text-[11px]" id="dropdown-help">
                <button onClick={() => { alert("Help Contents info"); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left cursor-pointer">
                  Help contents
                </button>
                <button onClick={() => { setShowAboutModal(true); setActiveMenu(null); }} className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left cursor-pointer">
                  About Thonny
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. EXPLICIT LIGHT INDUSTRIAL FLAT ACTION TOOLBAR */}
      {panels.toolbar && (
        <ThonnyToolbar 
          onNew={handleNewFile}
          onOpen={handleOpenFileDummy}
          onSave={handleSaveFile}
          onRun={handleRunCurrentScript}
          onDebug={handleDebugCurrentScript}
          onStepOver={handleStepOver}
          onStepInto={handleStepInto}
          onStepOut={handleStepOut}
          onResume={handleResume}
          onStop={handleStopExecution}
          executionState={executionState}
        />
      )}

      {/* 4. MAIN CENTRAL SPLIT WORKSPACE INTERFACE */}
      <div className="flex-grow flex min-h-0 select-none bg-[#eee] px-1.5 pb-0.5 relative z-20">
        
        {/* Workspace Central Panels: Code Tabs & Shell (Plotter) Output */}
        <div className="flex-grow flex flex-col min-w-0" id="thonny-editor-and-repl-block">
          
          {/* Top Panel: Python Editor (usually 70% height) */}
          <div className="flex-grow flex flex-col min-h-0 bg-white border-b border-[#D0D0D0]" style={{ height: `calc(100% - ${panels.shell ? bottomHeight : 0}px)` }}>
            
            {/* Editor Square Tabs bar */}
            <div className="h-6 bg-[#eee] flex items-end border-b border-[#d8d8d8] overflow-x-auto select-none gap-[1px]" id="editor-tabs-bar">
              {files.map(f => (
                <div 
                  key={f.id}
                  onClick={() => setActiveFileId(f.id)}
                  className={`h-[22px] px-3 flex items-center gap-1.5 text-[11px] font-sans border-t border-x rounded-t-sm transition-colors cursor-pointer select-none ${
                    f.id === activeFileId 
                      ? "bg-white text-black font-semibold border-[#D0D0D0] z-10" 
                      : "bg-[#E0E0E0] text-[#555555] border-[#D0D0D0]/60 hover:bg-[#EAEAEA]"
                  }`}
                  id={`tab-${f.id}`}
                >
                  <span>{f.name}{f.isSaved ? "" : " *"}</span>
                  <button 
                    onClick={(e) => handleCloseTab(f.id, e)}
                    className="hover:bg-red-400/20 text-[#888888] hover:text-red-700 rounded-sm w-3.5 h-3.5 flex items-center justify-center text-[10px] cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              ))}
              
              {/* Add New Quick Tab */}
              <button 
                onClick={handleNewFile}
                className="hover:bg-[#D5D5D5] active:bg-[#C0C0C0] p-1 rounded-sm cursor-pointer ml-1 text-[#555555]"
                title="New Empty Document"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Main Code Editor canvas */}
            <div className="flex-grow min-h-0 relative select-text" id="main-editor-container">
              {files.length > 0 ? (
                <ThonnyEditor 
                  activeFile={activeFile}
                  onChangeContent={handleEditorContentChange}
                  onCursorChange={(line, col) => setCursorPos({ line, col })}
                  showLineNumbers={panels.lineNumbers}
                />
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-[#888888] select-none">
                  <span className="text-[12px] font-semibold">No active file tabs open in Thonny.</span>
                  <button 
                    onClick={handleNewFile}
                    className="mt-2 text-[11px] px-3 py-1 bg-[#3273DC] hover:bg-[#275cb3] text-white rounded cursor-pointer transition-all"
                  >
                    Create New File
                  </button>
                </div>
              )}

              {/* Simulated execution debugger visual overlay pointing at line highlight */}
              {debugLineHighlight !== null && (
                <div 
                  className="absolute left-0 w-full bg-yellow-100/50 border-y border-yellow-300 pointer-events-none transition-all"
                  style={{
                    top: `${8 + (debugLineHighlight - 1) * 18}px`,
                    height: "18px",
                  }}
                  id="debugger-line-marker"
                >
                  <div className="absolute left-[3px] top-0.5 text-yellow-600 font-bold text-[10px] leading-3 select-none">
                    ➡
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Draggable vertical resizing split bar */}
          {panels.shell && (
            <div 
              onMouseDown={() => { isDraggingBottomRef.current = true; }}
              className="h-1.5 bg-[#eee] hover:bg-[#3273DC]/30 cursor-row-resize flex-shrink-0"
              id="draggable-bottom-splitter"
            />
          )}

          {/* Bottom Panel: Interactive Shell REPL (or optional Plotter tab) */}
          {panels.shell && (
            <div 
              className="bg-[#fcfcfc] border border-[#d8d8d8] flex flex-col min-h-0 relative flex-shrink-0"
              style={{ height: `${bottomHeight}px` }}
              id="thonny-repl-terminal"
            >
              <div className="h-5 bg-[#F0F0F0] border-b border-[#D0D0D0] flex items-center justify-between px-2 text-[11px] select-none flex-shrink-0 font-sans">
                <div className="flex gap-1">
                  <span className="font-semibold px-2 hover:bg-white/50 rounded cursor-pointer text-[#333333]">Shell</span>
                </div>
                <div className="flex items-center gap-1 text-[#888888]">
                  <button onClick={() => handleTogglePanel("shell")} className="hover:text-red-500 font-bold px-1 text-[11px] cursor-pointer">×</button>
                </div>
              </div>

              {/* Interactive REPL logs & prompt */}
              <div className="flex-grow overflow-y-auto p-1.5 font-mono text-[13px] leading-[18px] select-text" id="repl-logs-scroll-block">
                
                {/* Historical output stream */}
                {shellHistory.map((line) => {
                  if (line.type === "input") {
                    return (
                      <div key={line.id} className="flex gap-1 whitespace-pre-wrap">
                        <span className="text-[#0000C8] font-bold">{">>> "}</span>
                        <span className="text-[#000000] font-sans font-medium">{line.text}</span>
                      </div>
                    );
                  }
                  if (line.type === "stderr") {
                    return (
                      <div key={line.id} className="text-[#D32F2F] whitespace-pre-wrap">
                        {line.text}
                      </div>
                    );
                  }
                  if (line.type === "system") {
                    return (
                      <div key={line.id} className="text-[#808080] italic whitespace-pre-wrap">
                        {line.text}
                      </div>
                    );
                  }
                  return (
                    <div key={line.id} className="text-[#000000] whitespace-pre-wrap">
                      {line.text}
                    </div>
                  );
                })}

                {/* Plotter View Embedded within bottom pane tabs if view plotter is checked */}
                {panels.plotter && plotterPoints.length > 0 && (
                  <div className="my-2 border border-[#E0E0E0] rounded bg-[#FAFAFA] overflow-hidden p-2">
                    {renderPlotterCurves()}
                  </div>
                )}

                {/* Interactive Shell active input line */}
                <form onSubmit={handleShellSubmit} className="flex gap-1 items-center mt-1 select-none">
                  <span className="text-[#0000C8] font-bold flex-shrink-0 font-mono select-none">{">>> "}</span>
                  <input
                    ref={shellInputRef}
                    type="text"
                    value={currentShellInput}
                    onChange={(e) => setCurrentShellInput(e.target.value)}
                    aria-label="Python Shell"
                    className="flex-grow font-mono text-[13px] text-black outline-none border-none bg-transparent caret-black py-0"
                    id="repl-terminal-input"
                  />
                </form>

                {aiShellStatus && (
                  <div className={`text-[10px] leading-4 ${aiShellStatus.text === "finish" ? "text-[#6a6a6a]" : "text-[#9b2828]"}`} role="status" id="shell-ai-status">
                    {aiShellStatus.text}
                    {aiShellStatus.code && (
                      <button type="button" disabled={isStealthActive} className="ml-2 underline cursor-pointer" onClick={() => void copyStealthCode(aiShellStatus.code!)}>Sao chép lại</button>
                    )}
                  </div>
                )}
                <div ref={shellBottomRef} />
              </div>
            </div>
          )}
        </div>

        {/* Draggable horizontal sidebar resizer */}
        {(panels.variables || panels.assistant || (panels.plotter && plotterPoints.length === 0)) && (
          <div 
            onMouseDown={() => { isDraggingSidebarRef.current = true; }}
            className="w-2 bg-[#eee] hover:bg-[#3273DC]/30 cursor-col-resize flex-shrink-0"
            id="draggable-sidebar-splitter"
          />
        )}

        {/* Right Sidebar split: Variables, Assistant and Plotter visualisers */}
        <div 
            className={`${panels.variables || panels.assistant || panels.plotter ? "flex" : "hidden"} bg-[#f0f0f0] flex-col min-w-0 select-none h-full shrink-0`}
            style={{ width: `min(${sidebarWidth}px, 46vw)` }}
            id="thonny-right-sidebar-panels"
          >
            
            {/* Upper Sidebar Slot: Variables Panel */}
            {panels.variables && (
              <div className="flex-1 min-h-0 flex flex-col bg-white border-b border-[#D0D0D0]" id="variables-inspector-pane">
                <div className="h-5 bg-[#F0F0F0] border-b border-[#D0D0D0] flex items-center justify-between px-2 text-[11px] select-none flex-shrink-0">
                  <span className="font-semibold text-[#555555]">Variables</span>
                  <button onClick={() => handleTogglePanel("variables")} className="text-[#888888] hover:text-red-500 font-bold text-[11px] cursor-pointer">×</button>
                </div>
                
                {/* Variables Gutter Data grid */}
                <div className="flex-grow overflow-auto p-1 font-sans text-[11px]">
                  {variables.length > 0 ? (
                    <table className="w-full text-left border-collapse" id="variables-inspect-table">
                      <thead>
                        <tr className="bg-[#EDEDED] text-[#555555]">
                          <th className="p-1 border border-[#DCDCDC] font-semibold pr-3">Name</th>
                          <th className="p-1 border border-[#DCDCDC] font-semibold px-2">Type</th>
                          <th className="p-1 border border-[#DCDCDC] font-semibold pl-2">Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {variables.map((v, idx) => (
                          <tr key={idx} className="hover:bg-[#EAF2FF]/50 transition-colors">
                            <td className="p-1 border border-[#E9E9E9] font-mono text-[#000000] break-all max-w-[80px]">{v.name}</td>
                            <td className="p-1 border border-[#E9E9E9] text-[#7836A3] italic">{v.type}</td>
                            <td className="p-1 border border-[#E9E9E9] font-mono text-blue-800 break-all max-w-[120px]">{v.value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full text-[#888888] text-center p-4">
                      <span>No active user variables initialized in execution scope.</span>
                      <span className="text-[10px] mt-1 opacity-80">Run or Debug a Python file to populate variables automatically.</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            <AssistantPane
              visible={panels.assistant}
              focusRequest={assistantFocus}
              onClose={toggleAssistant}
              code={activeFile?.content ?? ""}
              lastException={lastException}
              models={aiModels}
            />

            {/* Bottom Sidebar Slot: Plotter Wave Graph */}
            {panels.plotter && plotterPoints.length === 0 && (
              <div className="h-[210px] flex flex-col bg-white" id="plotter-pane">
                <div className="h-5 bg-[#F0F0F0] border-b border-[#D0D0D0] flex items-center justify-between px-2 text-[11px] select-none flex-shrink-0">
                  <span className="font-semibold text-[#555555]">Plotter</span>
                  <button onClick={() => handleTogglePanel("plotter")} className="text-[#888888] hover:text-red-500 font-bold text-[11px] cursor-pointer">×</button>
                </div>
                <div className="flex-grow">
                  {renderPlotterCurves()}
                </div>
              </div>
            )}

        </div>
      </div>

      {/* 5. BOTTOM STATUS BAR */}
      <div 
        className="h-[22px] bg-[#eee] flex items-center justify-between px-2 select-none text-[11px] relative z-30 shrink-0"
        id="thonny-layout-status-bar"
      >
        {/* Left Side Status */}
        <div className="flex items-center gap-1.5">
          <span>{executionState === "idle" ? "" : executionState === "running" ? "Running script…" : "Debugging…"}</span>
        </div>

        {/* Right coordinates & dropdown active device profiles */}
        <div className="flex items-center gap-4">
          <span className="text-[#666666]">
            Line {cursorPos.line} : Col {cursorPos.col}
          </span>
          
          <button 
            onClick={() => setShowDeviceDropdown(!showDeviceDropdown)}
            className="flex items-center gap-1 hover:bg-[#ddd] px-1 cursor-pointer"
            id="status-active-interpreter-pill"
            aria-expanded={showDeviceDropdown}
            title="Interpreter và model AI"
          >
            <span>{activeDevice}</span>
            <span aria-hidden="true">≡</span>
          </button>
          
          {showDeviceDropdown && (
            <div className="absolute right-2 bottom-6 w-[280px] bg-white border border-[#A0A0A0] shadow-md py-1.5 flex flex-col z-50 text-[11px] max-h-[360px] overflow-y-auto" id="dropdown-interpreter-selection">
              <div className="px-3 py-1 text-[#333] font-semibold">Model AI</div>
              {(["gemini", "openai"] as const).map(provider => (
                <label key={provider} className="flex items-center justify-between gap-2 px-3 py-1">
                  {provider === "gemini" ? "Gemini" : "OpenAI"}
                  <select value={aiModels[provider]} onChange={event => {
                    const model = event.target.value;
                    setAiModels(previous => ({ ...previous, [provider]: model }));
                  }} className="min-w-0 w-40 border border-[#c8c8c8] bg-white px-1.5 py-0.5">
                    {AI_MODELS[provider].map(model => <option key={model.id} value={model.id}>{model.label}</option>)}
                  </select>
                </label>
              ))}
              <div className="my-1 border-t border-[#e5e5e5]" />
              <div className="px-3 py-1 font-semibold text-[#888888] border-b border-[#E9E9E9] mb-1">Select Interpreter profile:</div>
              {["Python 3 • Browser", "MicroPython (Raspberry Pi Pico)", "CircuitPython on Device", "Thonny's Python (embedded)"].map(opt => (
                <button
                  key={opt}
                  onClick={() => {
                    setActiveDevice(opt);
                    setShowDeviceDropdown(false);
                    setShellHistory(prev => [
                      ...prev,
                      { id: Math.random().toString(), type: "system", text: `>>> Active device profile switched successfully to: ${opt}` }
                    ]);
                  }}
                  className="px-4 py-1.5 hover:bg-[#3273DC] hover:text-white text-left flex justify-between items-center cursor-pointer"
                >
                  <span>{opt}</span>
                  {activeDevice === opt && <Check className="w-3 h-3 text-[#3273DC] hover:text-white" />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ===================== ABOUT THONNY DIALOG MODAL ===================== */}
      {showAboutModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 select-none">
          <div className="w-[430px] bg-[#F0F0F0] border border-[#707070] shadow-xl p-5 relative font-sans text-[#333333] rounded-sm">
            <button 
              onClick={() => setShowAboutModal(false)}
              className="absolute right-3 top-3 hover:bg-gray-200 p-1 rounded-full cursor-pointer text-[#505050]"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-start gap-4">
              <div className="p-2.5 bg-white border border-[#C0C0C0] rounded">
                <span className="font-mono text-3xl font-extrabold text-[#333333]">Th</span>
              </div>
              <div className="flex-grow">
                <h2 className="text-xl font-bold tracking-tight text-[#000000]">Thonny Python IDE</h2>
                <p className="text-[11px] text-[#666666] mt-0.5">Version 4.1.4 (Vite Embedded Clone)</p>
                <p className="text-[12px] mt-3 leading-5">
                  Thonny is a simple, lightweight Python IDE designed specifically for beginners. 
                  It includes an easy debugger, real-time variables viewer, and diagnostic assistant.
                </p>
                <p className="text-[11px] text-[#888888] mt-4">
                  Built with React &amp; Tailwind. Open source software licensed under Mit License.
                </p>
                <div className="mt-5 flex justify-end">
                  <button 
                    onClick={() => setShowAboutModal(false)}
                    className="px-4 py-1 border border-[#A0A0A0] bg-white hover:bg-[#EAEAEA] active:bg-[#DCDCDC] text-[12px] rounded-sm cursor-pointer shadow-sm min-w-[80px]"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== PACKAGE MANAGER (MANAGE PACKAGES) DIALOG MODAL ===================== */}
      {showManagePackagesModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-40 select-none">
          <div className="w-[580px] h-[440px] bg-[#F0F0F0] border border-[#707070] shadow-2xl flex flex-col font-sans text-black relative rounded-sm">
            
            {/* Header Title bar */}
            <div className="h-8 bg-[#DFDFDF] border-b border-[#C0C0C0] flex items-center justify-between px-3">
              <span className="text-[12px] font-semibold text-[#303030]">Manage Packages for Thonny</span>
              <button 
                onClick={() => { setShowManagePackagesModal(false); setSelectedPkg(null); }}
                className="hover:bg-red-500 hover:text-white p-1 rounded-sm cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Main Package search & detail section */}
            <div className="flex-grow flex min-h-0">
              
              {/* Left Side: Package list search results */}
              <div className="w-52 border-r border-[#C0C0C0] p-3 flex flex-col gap-2 min-h-0">
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Search package..."
                    value={packageSearchInput}
                    onChange={(e) => setPackageSearchInput(e.target.value)}
                    className="w-full pl-7 pr-2 py-1 bg-white border border-[#A0A0A0] text-[11px] outline-none rounded-sm"
                  />
                  <Search className="w-3.5 h-3.5 absolute left-2 top-2 text-[#888888]" />
                </div>

                <div className="flex-grow overflow-y-auto border border-[#B0B0B0] bg-white rounded-sm mt-1 p-1">
                  {customPackages
                    .filter(p => !packageSearchInput || p.name.includes(packageSearchInput.toLowerCase()))
                    .map(pkg => (
                      <button
                        key={pkg.name}
                        onClick={() => setSelectedPkg(pkg)}
                        className={`w-full text-left px-2 py-1.5 text-[11px] rounded transition-colors flex items-center justify-between cursor-pointer ${
                          selectedPkg?.name === pkg.name 
                            ? "bg-[#3273DC] text-white" 
                            : "hover:bg-[#EAEAEA] text-black"
                        }`}
                      >
                        <span>{pkg.name}</span>
                        {pkg.installed && (
                          <span className={`${selectedPkg?.name === pkg.name ? "text-white" : "text-emerald-600"} text-[9px] font-semibold`}>
                            Installed
                          </span>
                        )}
                      </button>
                    ))}
                </div>
              </div>

              {/* Right Side: Package interactive inspection */}
              <div className="flex-grow p-4 overflow-y-auto bg-white flex flex-col relative">
                {selectedPkg ? (
                  <div className="flex flex-col h-full relative">
                    <h3 className="text-base font-bold text-[#1b5cb8]">{selectedPkg.name}</h3>
                    <p className="text-[11px] text-gray-500 mt-0.5">Latest version: {selectedPkg.version}</p>
                    
                    <p className="text-[12px] mt-4 leading-5 text-gray-700">
                      {selectedPkg.summary}
                    </p>

                    <p className="text-[11px] text-gray-400 mt-3 italic">
                      Command: pip install {selectedPkg.name}
                    </p>

                    <div className="mt-auto pt-6 flex justify-between select-none">
                      {selectedPkg.installed ? (
                        <button
                          onClick={() => handleUninstallPackage(selectedPkg.name)}
                          className="px-3 py-1 border border-[#D32F2F] text-[#D32F2F] hover:bg-red-50 text-[11px] rounded cursor-pointer font-semibold transition-colors"
                        >
                          Uninstall Package
                        </button>
                      ) : (
                        <button
                          onClick={() => handleInstallPackage(selectedPkg.name)}
                          disabled={pkgInstallationLoading}
                          className="px-4 py-1.5 bg-[#3273DC] hover:bg-[#275cb3] text-white text-[11px] rounded cursor-pointer font-semibold transition-colors min-w-[120px]"
                        >
                          Install package
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full text-[#888888] select-none text-center">
                    <Layers className="w-10 h-10 mb-2 opacity-50 text-gray-400" />
                    <span className="text-[12px] font-semibold">Select a Python package from the list</span>
                    <span className="text-[11px] mt-0.5 px-4 opacity-80">You can simulate standard package installations within your Python micro-environment.</span>
                  </div>
                )}

                {pkgInstallationLoading && (
                  <div className="absolute inset-0 bg-white/95 z-35 flex flex-col items-center justify-center gap-2 select-none">
                    <div className="w-7 h-7 rounded-full border-4 border-[#3273DC]/20 border-t-[#3273DC] animate-spin"></div>
                    <span className="text-[11px] font-semibold text-[#3273DC]">Configuring dependencies...</span>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom button controls */}
            <div className="h-10 bg-[#DFDFDF] border-t border-[#C0C0C0] px-3 flex items-center justify-end flex-shrink-0 select-none">
              <button 
                onClick={() => { setShowManagePackagesModal(false); setSelectedPkg(null); }}
                className="px-4 py-1 border border-[#A0A0A0] bg-white hover:bg-[#EAEAEA] active:bg-[#DCDCDC] text-[12px] rounded-sm cursor-pointer shadow-sm min-w-[80px]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== OPTIONS (OPTIONS...) DIALOG MODAL ===================== */}
      {showOptionsModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-45 select-none">
          <div className="w-[500px] bg-[#F0F0F0] border border-[#707070] shadow-2xl flex flex-col font-sans text-black rounded-sm">
            
            {/* Header Title */}
            <div className="h-8 bg-[#DFDFDF] border-b border-[#C0C0C0] flex items-center justify-between px-3">
              <span className="text-[12px] font-semibold text-[#303030]">Thonny options</span>
              <button onClick={() => setShowOptionsModal(false)} className="hover:bg-red-500 hover:text-white p-1 rounded-sm cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form settings */}
            <div className="p-5 flex flex-col gap-4">
              <div className="border border-[#BFBFBF] bg-white p-4 flex flex-col gap-4 rounded-sm">
                <h3 className="font-semibold text-[12px] text-[#2c5cb8] border-b border-[#EDEDED] pb-1">Font &amp; Styling options</h3>
                
                {/* Editor font family */}
                <div className="flex items-center justify-between text-[11px]">
                  <span>Editor font family:</span>
                  <select 
                    value={editorFontName}
                    onChange={(e) => setEditorFontName(e.target.value)}
                    className="w-44 px-2 py-1 border border-[#A0A0A0] bg-white text-[11px] rounded shadow-sm focus:outline-none focus:border-[#3273DC]"
                  >
                    {["Consolas", "Courier New", "Monospace", "JetBrains Mono", "Courier"].map(f => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>

                {/* Editor Font Size */}
                <div className="flex items-center justify-between text-[11px]">
                  <span>Default font sizing:</span>
                  <select 
                    value={editorFontSize}
                    onChange={(e) => setEditorFontSize(e.target.value)}
                    className="w-44 px-2 py-1 border border-[#A0A0A0] bg-white text-[11px] rounded shadow-sm focus:outline-none focus:border-[#3273DC]"
                  >
                    {["11px", "12px", "13px", "14px", "16px", "18px"].map(sz => (
                      <option key={sz} value={sz}>{sz}</option>
                    ))}
                  </select>
                </div>

                {/* General theme preset */}
                <div className="flex items-center justify-between text-[11px]">
                  <span>Visual Theme Preset:</span>
                  <select 
                    value={selectedTheme}
                    onChange={(e) => {
                      setSelectedTheme(e.target.value);
                      if (e.target.value === "Retro Slate") {
                        setEditorFontName("Courier New");
                      } else {
                        setEditorFontName("Consolas");
                      }
                    }}
                    className="w-44 px-2 py-1 border border-[#A0A0A0] bg-white text-[11px] rounded shadow-sm focus:outline-none focus:border-[#3273DC]"
                  >
                    {["Regular UI", "Retro Slate", "Dark Slate", "Industrial Compact"].map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Advanced configuration simulator */}
              <div className="border border-[#BFBFBF] bg-white p-4 flex flex-col gap-2 rounded-sm">
                <h3 className="font-semibold text-[12px] text-[#2c5cb8] border-b border-[#EDEDED] pb-1">MicroPython Options</h3>
                <div className="flex items-center gap-2 text-[11px] mt-1 text-[#666666]">
                  <input type="checkbox" defaultChecked id="cb-auto-flash" className="cursor-pointer" />
                  <label htmlFor="cb-auto-flash" className="cursor-pointer">Automatically flash boot files onto connection</label>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-[#666666]">
                  <input type="checkbox" defaultChecked id="cb-suppress-warnings" className="cursor-pointer" />
                  <label htmlFor="cb-suppress-warnings" className="cursor-pointer">Suppress active COM port warning tracebacks</label>
                </div>
              </div>
            </div>

            {/* Buttons control footer */}
            <div className="h-12 bg-[#DFDFDF] border-t border-[#C0C0C0] px-4 flex items-center justify-end gap-2 flex-shrink-0 select-none">
              <button 
                onClick={handleSaveOptions}
                className="px-4 py-1.5 bg-[#3273DC] hover:bg-[#275cb3] text-white text-[12px] font-semibold rounded cursor-pointer shadow-sm min-w-[80px]"
              >
                Apply
              </button>
              <button 
                onClick={() => setShowOptionsModal(false)}
                className="px-4 py-1 border border-[#A0A0A0] bg-white hover:bg-[#EAEAEA] active:bg-[#DCDCDC] text-[12px] rounded-sm cursor-pointer shadow-sm min-w-[80px]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
