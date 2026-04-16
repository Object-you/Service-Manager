import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";

interface TerminalPanelProps {
  lines: string[];
  onSubmit: (input: string) => Promise<void>;
  onInterrupt?: () => void;
}

function TerminalPanel({ lines, onSubmit, onInterrupt }: TerminalPanelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const onSubmitRef = useRef(onSubmit);
  const renderedLines = useRef(0);

  useEffect(() => {
    onSubmitRef.current = onSubmit;
  }, [onSubmit]);

  useEffect(() => {
    if (!containerRef.current) {
      return;
    }

    const terminal = new Terminal({
      cursorBlink: true,
      convertEol: true,
      fontSize: 13
    });
    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);
    terminal.open(containerRef.current);
    fitAddon.fit();
    terminal.focus();

    terminal.onData((text) => {
      if (text === "\u0003") {
        onInterrupt?.();
      }
      void onSubmitRef.current(text);
    });

    const resizeObserver = new ResizeObserver(() => fitAddon.fit());
    resizeObserver.observe(containerRef.current);

    terminalRef.current = terminal;
    fitAddonRef.current = fitAddon;
    return () => {
      resizeObserver.disconnect();
      terminal.dispose();
    };
  }, []);

  useEffect(() => {
    if (!terminalRef.current || renderedLines.current >= lines.length) {
      return;
    }
    const delta = lines.slice(renderedLines.current);
    renderedLines.current = lines.length;
    delta.forEach((chunk) => terminalRef.current?.write(chunk));
  }, [lines]);

  return <div className="terminal-panel" ref={containerRef} onClick={() => terminalRef.current?.focus()} />;
}

export default TerminalPanel;
