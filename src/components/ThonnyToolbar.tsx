import React from "react";

interface ThonnyToolbarProps {
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  onRun: () => void;
  onDebug: () => void;
  onStepOver: () => void;
  onStepInto: () => void;
  onStepOut: () => void;
  onResume: () => void;
  onStop: () => void;
  executionState: "idle" | "running" | "debugging";
}

export const ThonnyToolbar: React.FC<ThonnyToolbarProps> = ({
  onNew,
  onOpen,
  onSave,
  onRun,
  onDebug,
  onStepOver,
  onStepInto,
  onStepOut,
  onResume,
  onStop,
  executionState,
}) => {
  return (
    <div
      className="h-9 bg-[#eee] flex items-center px-1.5 gap-0.5 select-none shrink-0"
      id="thonny-main-toolbar"
    >
      {/* 1. New File */}
      <button
        onClick={onNew}
        title="New (Ctrl+N)"
        className="w-7 h-7 flex items-center justify-center hover:bg-[#D5D5D5] active:bg-[#C0C0C0] border border-transparent hover:border-[#B0B0B0] rounded-sm transition-all cursor-pointer"
        id="tb-btn-new"
      >
        <svg width="18" height="18" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M2.5 1.5H10.5L13.5 4.5V14.5H2.5V1.5Z" fill="white" stroke="#555555" strokeWidth="1.2" strokeLinejoin="round"/>
          <path d="M10.5 1.5V4.5H13.5" fill="none" stroke="#555555" strokeWidth="1.2" strokeLinejoin="round"/>
        </svg>
      </button>

      {/* 2. Open File */}
      <button
        onClick={onOpen}
        title="Open... (Ctrl+O)"
        className="w-7 h-7 flex items-center justify-center hover:bg-[#D5D5D5] active:bg-[#C0C0C0] border border-transparent hover:border-[#B0B0B0] rounded-sm transition-all cursor-pointer"
        id="tb-btn-open"
      >
        <svg width="18" height="18" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M1.5 5.5V13.5H14.5V5.5H1.5Z" fill="#FFE180" stroke="#CC9E00" strokeWidth="1" strokeLinejoin="round"/>
          <path d="M1.5 5.5H14.5V3.5H9.5L7.5 1.5H1.5V5.5Z" fill="#F0C420" stroke="#CC9E00" strokeWidth="1" strokeLinejoin="round"/>
          <path d="M3.5 5.5L1.5 13.5" stroke="#CC9E00" strokeWidth="1"/>
        </svg>
      </button>

      {/* 3. Save File */}
      <button
        onClick={onSave}
        title="Save (Ctrl+S)"
        className="w-7 h-7 flex items-center justify-center hover:bg-[#D5D5D5] active:bg-[#C0C0C0] border border-transparent hover:border-[#B0B0B0] rounded-sm transition-all cursor-pointer"
        id="tb-btn-save"
      >
        <svg width="18" height="18" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M2.5 2.5H11.5L13.5 4.5V13.5H2.5V2.5Z" fill="#1b5cb8" stroke="#003366" strokeWidth="1" strokeLinejoin="round"/>
          <rect x="5" y="2.5" width="6" height="3.5" fill="white" stroke="#003366" strokeWidth="0.8"/>
          <rect x="6" y="3" width="2" height="2" fill="#555555"/>
          <rect x="4.5" y="8" width="7" height="5.5" fill="#EAEAEA" stroke="#003366" strokeWidth="0.8"/>
        </svg>
      </button>

      <span className="h-6 w-[1px] bg-[#D0D0D0] mx-1"></span>

      {/* 4. Run current script */}
      <button
        onClick={onRun}
        title="Run current script (F5)"
        className="w-7 h-7 flex items-center justify-center hover:bg-[#D5D5D5] active:bg-[#C0C0C0] border border-transparent hover:border-[#B0B0B0] rounded-sm transition-all cursor-pointer"
        id="tb-btn-run"
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="10" cy="10" r="9" fill="#2CA02C" stroke="#1E6B1E" strokeWidth="1" />
          <path d="M7.5 6V14L14.5 10L7.5 6Z" fill="white" />
        </svg>
      </button>

      {/* 5. Debug current script */}
      <button
        onClick={onDebug}
        title="Debug current script (Ctrl+F5)"
        className="w-7 h-7 flex items-center justify-center hover:bg-[#D5D5D5] active:bg-[#C0C0C0] border border-transparent hover:border-[#B0B0B0] rounded-sm transition-all cursor-pointer"
        id="tb-btn-debug"
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
          {/* Bug Legs */}
          <line x1="5" y1="8" x2="3" y2="7.5" stroke="#4A5568" strokeWidth="1.2" />
          <line x1="5" y1="10" x2="2.5" y2="10" stroke="#4A5568" strokeWidth="1.2" />
          <line x1="5" y1="12" x2="3" y2="12.5" stroke="#4A5568" strokeWidth="1.2" />
          <line x1="15" y1="8" x2="17" y2="7.5" stroke="#4A5568" strokeWidth="1.2" />
          <line x1="15" y1="10" x2="17.5" y2="10" stroke="#4A5568" strokeWidth="1.2" />
          <line x1="15" y1="12" x2="17" y2="12.5" stroke="#4A5568" strokeWidth="1.2" />
          {/* Antennas */}
          <path d="M9 4.5Q7.5 2.5 5.5 3" stroke="#4A5568" strokeWidth="1" fill="none" />
          <path d="M11 4.5Q12.5 2.5 14.5 3" stroke="#4A5568" strokeWidth="1" fill="none" />
          {/* Bug Body */}
          <rect x="6.5" y="5.5" width="7" height="10" rx="3.5" fill="#4B5563" stroke="#374151" strokeWidth="1" />
          <circle cx="8" cy="8" r="0.8" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="0.8" fill="#FFFFFF" />
          <line x1="10" y1="5.5" x2="10" y2="15" stroke="#374151" strokeWidth="1" />
          {/* Small green play icon on top is Thonny standard debugger insignia */}
          <polygon points="12,12 17,14.5 12,17" fill="#2CA02C" stroke="white" strokeWidth="0.5"/>
        </svg>
      </button>

      <span className="h-6 w-[1px] bg-[#D0D0D0] mx-1"></span>

      {/* 6. Step Over */}
      <button
        onClick={onStepOver}
        disabled={executionState !== "debugging"}
        title="Step over (F6)"
        className={`w-7 h-7 flex items-center justify-center rounded-sm transition-all border border-transparent ${
          executionState === "debugging"
            ? "hover:bg-[#D5D5D5] hover:border-[#B0B0B0] cursor-pointer"
            : "opacity-40 cursor-default"
        }`}
        id="tb-btn-stepover"
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
          {/* Horizontal base line */}
          <line x1="4" y1="15" x2="16" y2="15" stroke="#444444" strokeWidth="1.5" />
          {/* Arc yellow arrow jumping */}
          <path d="M5 11C5 7, 15 7, 15 11" stroke="#F5A623" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <polygon points="15,9 18,12.5 13.5,13.5" fill="#F5A623" />
        </svg>
      </button>

      {/* 7. Step Into */}
      <button
        onClick={onStepInto}
        disabled={executionState !== "debugging"}
        title="Step into (F7)"
        className={`w-7 h-7 flex items-center justify-center rounded-sm transition-all border border-transparent ${
          executionState === "debugging"
            ? "hover:bg-[#D5D5D5] hover:border-[#B0B0B0] cursor-pointer"
            : "opacity-40 cursor-default"
        }`}
        id="tb-btn-stepinto"
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
          {/* Horizontal line */}
          <line x1="4" y1="15" x2="16" y2="15" stroke="#444444" strokeWidth="1.5" />
          {/* Downward yellow arrow */}
          <line x1="10" y1="5" x2="10" y2="11.5" stroke="#F5A623" strokeWidth="2.2" strokeLinecap="round" />
          <polygon points="10,14.5 7,10 13,10" fill="#F5A623" />
        </svg>
      </button>

      {/* 8. Step Out */}
      <button
        onClick={onStepOut}
        disabled={executionState !== "debugging"}
        title="Step out (F8)"
        className={`w-7 h-7 flex items-center justify-center rounded-sm transition-all border border-transparent ${
          executionState === "debugging"
            ? "hover:bg-[#D5D5D5] hover:border-[#B0B0B0] cursor-pointer"
            : "opacity-40 cursor-default"
        }`}
        id="tb-btn-stepout"
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
          {/* Horizontal line */}
          <line x1="4" y1="5" x2="16" y2="5" stroke="#444444" strokeWidth="1.5" />
          {/* Upward jumping arced arrow */}
          <path d="M5 14C5 10, 15 10, 15 6" stroke="#F5A623" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <polygon points="15,4.5 12.5,8 17.5,7.5" fill="#F5A623" />
        </svg>
      </button>

      {/* 9. Resume */}
      <button
        onClick={onResume}
        disabled={executionState !== "debugging"}
        title="Resume (F9)"
        className={`w-7 h-7 flex items-center justify-center rounded-sm transition-all border border-transparent ${
          executionState === "debugging"
            ? "hover:bg-[#D5D5D5] hover:border-[#B0B0B0] cursor-pointer"
            : "opacity-40 cursor-default"
        }`}
        id="tb-btn-resume"
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
          {/* Play next to bar */}
          <polygon points="5,5 12,10 5,15" fill="#F5A623" stroke="#D38A10" strokeWidth="1" />
          <rect x="14" y="5" width="2.2" height="10" fill="#F5A623" stroke="#D38A10" strokeWidth="0.5" />
        </svg>
      </button>

      <span className="h-6 w-[1px] bg-[#D0D0D0] mx-1"></span>

      {/* 10. Stop / Restart */}
      <button
        onClick={onStop}
        title="Stop/Restart (Ctrl+F2)"
        className="w-7 h-7 flex items-center justify-center hover:bg-[#D5D5D5] active:bg-[#C0C0C0] border border-transparent hover:border-[#B0B0B0] rounded-sm transition-all cursor-pointer"
        id="tb-btn-stop"
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="10" cy="10" r="9" fill="#D32F2F" stroke="#9E1E1E" strokeWidth="1" />
          <path d="M7 7L13 13M13 7L7 13" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
};
