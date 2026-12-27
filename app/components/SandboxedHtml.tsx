"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useNoteFrameStorage } from "../lib/noteStorage";
import ImageLightbox, { type LightboxImage } from "./ImageLightbox";

/** Theme tokens mirrored into embedded notes, with light values for PDF export. */
const PRINT_THEME = {
  "--color-background": "#fff",
  "--color-on-background": "#171717",
  "--color-surface": "#fafafa",
  "--color-on-surface": "#171717",
  "--color-on-surface-variant": "#595959",
  "--color-surface-container-lowest": "#fff",
  "--color-surface-container-low": "#f5f5f5",
  "--color-surface-container": "#ededed",
  "--color-surface-container-high": "#e5e5e5",
  "--color-surface-container-highest": "#dedede",
  "--color-surface-border": "#dedede",
  "--color-outline": "#767676",
  "--color-outline-variant": "#dedede",
  "--color-primary": "#171717",
  "--color-on-primary": "#fff",
  "--color-secondary": "#595959",
  "--color-electric-blue": "#171717",
  "--color-success-teal": "#454545",
  "--color-error": "#171717",
  "--color-on-error": "#fff",
  "--portfolio-indigo-text": "#26348f",
  "--portfolio-accent": "#fa794a",
  "--portfolio-accent-ink": "#151926",
};

const readTheme = () => {
  const style = getComputedStyle(document.documentElement);
  const vars: Record<string, string> = {};
  for (const property of Object.keys(PRINT_THEME)) {
    const value = style.getPropertyValue(property).trim();
    if (value) vars[property] = value;
  }
  const scheme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  return { vars, scheme };
};

const syncFrameTheme = (frame: HTMLIFrameElement | null) => {
  frame?.contentWindow?.postMessage({ type: "note-theme", ...readTheme() }, "*");
};

const BASE_CSS = `
:root{--font-body:"Inter",system-ui,-apple-system,"Segoe UI",sans-serif;--font-heading:"Geist","Inter",system-ui,sans-serif;--font-mono:"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,monospace}
*,*::before,*::after{box-sizing:border-box}
html{background:transparent}
body{display:flow-root;margin:0;padding:0;background:transparent;color:var(--color-on-surface);font:16px/1.7 var(--font-body);-webkit-font-smoothing:antialiased;overflow-wrap:anywhere}
h1,h2,h3,h4{font-family:var(--font-heading);color:var(--color-on-surface);line-height:1.2;letter-spacing:-0.02em}
a{color:var(--color-electric-blue)}
code,pre,kbd{font-family:var(--font-mono)}
pre{overflow:auto;padding:1rem;border-radius:12px;background:var(--color-surface-container-low);border:1px solid var(--color-surface-border)}
hr{border:0;border-top:1px solid var(--color-surface-border)}
img,svg,canvas,video{max-width:100%}
img[data-note-image-preview]{cursor:zoom-in}
img[data-note-image-preview]:focus-visible{outline:2px solid var(--color-electric-blue);outline-offset:2px}
button,input,select,textarea{font:inherit;color:var(--color-on-surface);background:var(--color-surface-container-lowest);border:1px solid var(--color-surface-border);border-radius:10px;padding:.5rem .8rem}
button{cursor:pointer;background:var(--color-electric-blue);color:var(--color-on-primary);border-color:transparent;font-weight:600}
button:disabled{opacity:.55;cursor:not-allowed}
input:focus,select:focus,textarea:focus{outline:2px solid var(--color-electric-blue);outline-offset:1px}
table{border-collapse:collapse;max-width:100%}
th,td{border:1px solid var(--color-surface-border);padding:.5rem .75rem}
@media print{:root{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
`;

/** Answers the page's request for a printable snapshot of the note. */
const printBridge = (themed = false) => `  window.addEventListener("message",function(event){
    if(event.source!==parent || event.data?.type!=="note-print" || !event.ports[0])return;
    const port=event.ports[0];
    try {
      const copy=document.documentElement.cloneNode(true);
      ${themed ? `
      const colors=${JSON.stringify(PRINT_THEME)};
      for(const [token,color] of Object.entries(colors))copy.style.setProperty(token,color);
      copy.style.colorScheme="light";
      copy.setAttribute("data-theme","light");
      ` : ""}
      const originals=document.querySelectorAll("canvas,input,textarea,option");
      copy.querySelectorAll("canvas,input,textarea,option").forEach((node,index)=>{
        const live=originals[index];
        if(node instanceof HTMLCanvasElement){
          const image=document.createElement("img");
          image.src=live.toDataURL();
          image.style.cssText=live.style.cssText;
          image.style.width=live.clientWidth+"px";
          image.className=live.className;
          node.replaceWith(image);
        } else if(node instanceof HTMLInputElement){
          node.toggleAttribute("checked",live.checked);
          if(["password","file","hidden"].includes(node.type))node.removeAttribute("value");
          else node.setAttribute("value",live.value);
        } else if(node instanceof HTMLTextAreaElement)node.textContent=live.value;
        else node.toggleAttribute("selected",live.selected);
      });
      copy.querySelectorAll("script,base,meta[http-equiv],iframe,object,embed").forEach(node=>node.remove());
      port.postMessage(copy.outerHTML);
    } catch {
      port.postMessage(null);
    }
  });
`;

const buildBridge = (id: string, vars: Record<string, string>, scheme: string) => `
(function(){
  var ID=${JSON.stringify(id)};
  function apply(v,s){var r=document.documentElement;for(var k in v)r.style.setProperty(k,v[k]);r.style.colorScheme=s;r.setAttribute("data-theme",s);}
  apply(${JSON.stringify(vars)},${JSON.stringify(scheme)});
  window.addEventListener("message",function(e){if(e.source===parent&&e.data&&e.data.type==="note-theme")apply(e.data.vars,e.data.scheme);});
${printBridge(true)}  var interactive="a,button,[role='button'],[contenteditable='true']";
  function prepareImages(){
    for(var img of document.querySelectorAll("img:not([data-note-image-preview])")){
      if(img.closest(interactive))continue;
      if(!img.hasAttribute("tabindex"))img.tabIndex=0;
      img.setAttribute("data-note-image-preview","");
      img.setAttribute("aria-haspopup","dialog");
    }
  }
  function openImage(e){
    var img=e.target;
    if(!e.isTrusted||e.defaultPrevented||!(img instanceof HTMLImageElement)||!img.naturalWidth||img.closest(interactive))return;
    var src=img.currentSrc||img.src;
    if(!/^(https?:|data:image\\/)/i.test(src))return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    parent.postMessage({type:"note-image",id:ID,src:src,alt:img.alt},"*");
  }
  document.addEventListener("click",openImage,true);
  document.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" ")openImage(e);},true);
  var last=0;
  function send(){
    var body=document.body;
    var h=Math.ceil(Math.max(document.documentElement.getBoundingClientRect().height,body.getBoundingClientRect().top+window.scrollY+body.scrollHeight));
    if(h!==last){last=h;parent.postMessage({type:"note-height",id:ID,height:h},"*");}
    sendHeadings();
  }
  var lastHeadings="";
  function sendHeadings(){
    var list=[];
    document.querySelectorAll("h1,h2,h3").forEach(function(node){
      var text=node.textContent.replace(/\\s+/g," ").trim();
      if(!text||!node.getClientRects().length)return;
      list.push({text:text,level:Number(node.tagName[1]),top:Math.round(node.getBoundingClientRect().top+window.scrollY)});
    });
    var key=JSON.stringify(list);
    if(key!==lastHeadings){lastHeadings=key;parent.postMessage({type:"note-headings",id:ID,headings:list},"*");}
  }
  function start(){
    prepareImages();
    var resize=new ResizeObserver(send);
    resize.observe(document.documentElement);
    resize.observe(document.body);
    new MutationObserver(function(records){
      if(records.some(function(record){return record.addedNodes.length>0;}))prepareImages();
      send();
    }).observe(document.documentElement,{childList:true,subtree:true,attributes:true,characterData:true});
    send();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
  window.addEventListener("load",send);
})();`;

/** Escape "</script" so the bridge can live inside an inline script tag. */
const safeScript = (code: string) => code.replace(/<\/script/gi, "<\\/script");

const SAFETY_HEAD = `<meta http-equiv="Content-Security-Policy" content="object-src 'none'; frame-src 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<base href="about:srcdoc" target="_blank">`;

const VIEWPORT = '<meta name="viewport" content="width=device-width,initial-scale=1">';
const RESPONSIVE_VIEWPORT = `document.addEventListener("DOMContentLoaded",function(){
  document.querySelectorAll('meta[name="viewport" i]').forEach(function(meta){
    meta.content="width=device-width,initial-scale=1";
  });
});`;
const READER_SELECTION = `<style>
  html, body, body * { -webkit-user-select: none !important; user-select: none !important; }
  :is(input, textarea, [contenteditable]:not([contenteditable="false"])), [contenteditable]:not([contenteditable="false"]) * {
    -webkit-user-select: text !important; user-select: text !important;
  }
</style>`;

type FrameReaderOptions = { allowSelection?: boolean; responsive?: boolean; storageScript?: string };

// Start the document head before the author's markup and let the browser
// handle explicit or implicit head and body tags.
const withHead = (source: string, head: string) =>
  `<!DOCTYPE html>\n${head}\n${source.replace(/^((?:\s|<!--[\s\S]*?-->)*)<!doctype\s+html\s*>/i, "$1")}`;

/** The author's document untouched apart from the safety tags and print support. */
export const buildRawSrcDoc = (source: string, { allowSelection = true, responsive = false, storageScript = "" }: FrameReaderOptions = {}) =>
  withHead(source, `<meta charset="utf-8">
${SAFETY_HEAD}
${storageScript}
${responsive ? VIEWPORT : ""}
${allowSelection ? "" : READER_SELECTION}
<script>(function(){${safeScript(printBridge())}${responsive ? RESPONSIVE_VIEWPORT : ""}})();</script>`);

export const buildSrcDoc = (
  source: string,
  id: string,
  theme: { vars: Record<string, string>; scheme: string },
  { allowSelection = true, responsive = false, storageScript = "" }: FrameReaderOptions = {},
) => {
  const head = `<meta charset="utf-8">${VIEWPORT}
${SAFETY_HEAD}
${storageScript}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;600;700&family=Inter:wght@400;500;600&family=JetBrains+Mono&display=swap">
<style>${BASE_CSS}</style>
${allowSelection ? "" : READER_SELECTION}
<script>${safeScript(buildBridge(id, theme.vars, theme.scheme))}${responsive ? RESPONSIVE_VIEWPORT : ""}</script>`;

  return withHead(source, head);
};

/**
 * Renders author-supplied HTML/CSS/JS in an opaque-origin iframe: scripts run,
 * but cannot touch the parent page, its cookies, storage or Supabase session.
 * The iframe is borderless/transparent, auto-sizes to its content and mirrors
 * the site's theme tokens so it blends with the surrounding page.
 */
export default function SandboxedHtml({ source, title, eager, allowSelection, responsive, storageNoteId }: Omit<FrameReaderOptions, "storageScript"> & {
  source: string; title?: string; eager?: boolean; storageNoteId?: string;
}) {
  const id = useId();
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const storageScript = useNoteFrameStorage(storageNoteId, frameRef);
  const [srcDoc, setSrcDoc] = useState<string | null>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [lightbox, setLightbox] = useState<LightboxImage | null>(null);

  useEffect(() => {
    setHeight(null);
    if (storageNoteId && !storageScript) setSrcDoc(null);
    else setSrcDoc(buildSrcDoc(source, id, readTheme(), { allowSelection, responsive, storageScript }));
  }, [source, id, allowSelection, responsive, storageNoteId, storageScript]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (event.source !== frameRef.current?.contentWindow || !data || data.id !== id) return;

      if (data.type === "note-height" && typeof data.height === "number" && Number.isFinite(data.height)) {
        setHeight(Math.min(Math.max(data.height, 40), 20000));
      }
      if (
        data.type === "note-image" && event.origin === "null" &&
        navigator.userActivation?.isActive !== false && typeof data.alt === "string" &&
        typeof data.src === "string" && /^(https?:\/\/|data:image\/[\w.+-]+[;,])/i.test(data.src)
      ) {
        setLightbox({ src: data.src, alt: data.alt });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [id]);

  useEffect(() => {
    const observer = new MutationObserver(() => {
      syncFrameTheme(frameRef.current);
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });
    return () => observer.disconnect();
  }, []);

  if (srcDoc === null) return <div style={{ height: 160 }} aria-busy="true" />;

  return (
    <>
      <iframe
        ref={frameRef}
        title={title ? `Interactive note: ${title}` : "Interactive note"}
        srcDoc={srcDoc}
        onLoad={(event) => syncFrameTheme(event.currentTarget)}
        data-note-ready={height === null ? undefined : ""}
        sandbox="allow-scripts allow-popups"
        referrerPolicy="no-referrer"
        loading={eager ? "eager" : "lazy"}
        style={{ width: "100%", height: height ?? 160, border: 0, display: "block", background: "transparent", colorScheme: "normal" }}
      />
      <ImageLightbox image={lightbox} onClose={() => setLightbox(null)} />
    </>
  );
}
