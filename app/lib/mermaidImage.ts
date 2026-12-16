"use client";

export type MermaidPng = { dataUrl: string; width: number; height: number };

/**
 * Renders a mermaid diagram to a PNG (for PDF export). Uses plain SVG text
 * (no foreignObject) so the canvas is never tainted, always on a light theme.
 */
export async function renderMermaidToPng(source: string, scale = 2): Promise<MermaidPng | null> {
  try {
    const { default: mermaid } = await import("mermaid");
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: "neutral",
      fontFamily: "Helvetica, Arial, sans-serif",
      htmlLabels: false,
      flowchart: { htmlLabels: false },
    });
    const id = `mermaid-pdf-${Math.random().toString(36).slice(2)}`;
    let svg: string;
    try {
      ({ svg } = await mermaid.render(id, source));
    } catch {
      document.getElementById(`d${id}`)?.remove();
      return null;
    }

    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    const root = doc.documentElement;
    const viewBox = root.getAttribute("viewBox")?.split(/[\s,]+/).map(Number);
    if (!viewBox || viewBox.length < 4 || !viewBox[2] || !viewBox[3]) return null;
    const [, , vbW, vbH] = viewBox;
    root.setAttribute("width", String(vbW));
    root.setAttribute("height", String(vbH));
    root.removeAttribute("style");
    const markup = new XMLSerializer().serializeToString(root);

    const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }));
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = url;
      });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(vbW * scale);
      canvas.height = Math.round(vbH * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return { dataUrl: canvas.toDataURL("image/png"), width: vbW, height: vbH };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}
