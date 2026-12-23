import { BrowserNode } from "./browser";
import { NoteNode } from "./note";
import { AgentNode, TerminalNode } from "./node-types";

export const nodeTypes = {
  note: NoteNode,
  terminal: TerminalNode,
  agent: AgentNode,
  browser: BrowserNode,
};
