"use client";

import { useEffect, useRef } from "react";
import { CodeJar } from "codejar";
import hljs from "highlight.js/lib/core";
import css from "highlight.js/lib/languages/css";
import javascript from "highlight.js/lib/languages/javascript";
import xml from "highlight.js/lib/languages/xml";

if (!hljs.getLanguage("xml")) hljs.registerLanguage("xml", xml);
if (!hljs.getLanguage("css")) hljs.registerLanguage("css", css);
if (!hljs.getLanguage("javascript")) hljs.registerLanguage("javascript", javascript);

// Keep huge pasted documents responsive by skipping token highlighting above 150 KB.
const MAX_HIGHLIGHT_CHARS = 150_000;

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function highlightHtml(editor: HTMLElement) {
  const code = editor.textContent ?? "";
  if (!code) {
    editor.innerHTML = "";
    return;
  }
  editor.innerHTML =
    code.length > MAX_HIGHLIGHT_CHARS
      ? escapeHtml(code)
      : hljs.highlight(code, { language: "xml", ignoreIllegals: true }).value;
}

type HtmlCodeJarEditorProps = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  minHeight?: string;
};

export default function HtmlCodeJarEditor({
  value,
  onChange,
  disabled = false,
  placeholder = `<!DOCTYPE html>\n<html lang="en">\n  ...\n</html>`,
  ariaLabel = "Product HTML source",
  minHeight = "480px",
}: HtmlCodeJarEditorProps) {
  const editorRef = useRef<HTMLPreElement | null>(null);
  const jarRef = useRef<ReturnType<typeof CodeJar> | null>(null);
  const onChangeRef = useRef(onChange);
  const lastValueRef = useRef(value);
  const editableModeRef = useRef<string>("plaintext-only");

  onChangeRef.current = onChange;

  useEffect(() => {
    const element = editorRef.current;
    if (!element) return;

    const jar = CodeJar(element, highlightHtml, {
      tab: "  ",
      spellcheck: false,
      catchTab: true,
      preserveIdent: true,
      addClosing: true,
      history: true,
    });

    jar.updateCode(lastValueRef.current, false);
    editableModeRef.current = element.getAttribute("contenteditable") || "true";
    jar.onUpdate((code) => {
      lastValueRef.current = code;
      onChangeRef.current(code);
    });

    jarRef.current = jar;
    return () => {
      jar.destroy();
      jarRef.current = null;
    };
  }, []);

  useEffect(() => {
    const jar = jarRef.current;
    if (!jar) return;
    if (value !== lastValueRef.current) {
      lastValueRef.current = value;
      jar.updateCode(value, false);
    }
  }, [value]);

  useEffect(() => {
    const element = editorRef.current;
    if (!element) return;
    if (disabled) {
      element.setAttribute("contenteditable", "false");
      element.setAttribute("aria-disabled", "true");
    } else {
      element.setAttribute("contenteditable", editableModeRef.current);
      element.removeAttribute("aria-disabled");
    }
  }, [disabled]);

  return (
    <pre
      ref={editorRef}
      role="textbox"
      aria-multiline="true"
      aria-label={ariaLabel}
      data-placeholder={placeholder}
      data-empty={value.length === 0 ? "true" : undefined}
      spellCheck={false}
      className={`codejar-html hljs ${disabled ? "pointer-events-none opacity-60" : ""}`}
      style={{ minHeight }}
    />
  );
}
