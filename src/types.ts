export interface PyFile {
  id: string;
  name: string;
  content: string;
  path: string;
  isSaved: boolean;
}

export interface ShellLine {
  id: string;
  type: "stdout" | "stderr" | "input" | "system" | "prompt";
  text: string;
}

export interface PyVariable {
  name: string;
  type: string;
  value: string;
  raw: any;
}

export type ExecutionState = "idle" | "running" | "debugging";

export interface PanelsVisibility {
  toolbar: boolean;
  shell: boolean;
  variables: boolean;
  assistant: boolean;
  plotter: boolean;
  lineNumbers: boolean;
}

export interface LibraryPackage {
  name: string;
  version: string;
  summary: string;
  installed: boolean;
}
