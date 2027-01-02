"use client";

import { useEffect, useId, useRef, useState } from "react";

const THEME_TOKENS = [
  "--color-background",
  "--color-on-background",
  "--color-surface",
  "--color-surface-dim",
  "--color-surface-bright",
  "--color-surface-container-lowest",
  "--color-surface-container-low",
  "--color-surface-container",
  "--color-surface-container-high",
  "--color-surface-container-highest",
  "--color-on-surface",
  "--color-on-surface-variant",
  "--color-surface-border",
  "--color-outline",
  "--color-outline-variant",
  "--color-primary",
  "--color-on-primary",
  "--color-secondary",
  "--color-on-secondary",
  "--color-electric-blue",
  "--color-success-teal",
  "--color-error",
  "--color-on-error",
  "--portfolio-indigo-text",
  "--portfolio-accent",
  "--portfolio-accent-ink",
  "--deck-bg",
  "--deck-card",
  "--deck-art",
  "--deck-line",
  "--deck-ink",
  "--deck-muted",
  "--deck-shadow",
] as const;

const HEADER_OFFSET_PX = 64;
const MIN_FRAME_HEIGHT_PX = 480;
const MAX_FRAME_HEIGHT_PX = 40000;

const readTheme = () => {
  const style = getComputedStyle(document.documentElement);
  const vars: Record<string, string> = {};
  for (const property of THEME_TOKENS) {
    const value = style.getPropertyValue(property).trim();
    if (value) vars[property] = value;
  }
  const scheme: "dark" | "light" =
    document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  return { vars, scheme };
};

const syncFrameTheme = (frame: HTMLIFrameElement | null, id: string) => {
  frame?.contentWindow?.postMessage(
    { type: "product-theme", id, ...readTheme() },
    "*",
  );
};

const safeScript = (code: string) => code.replace(/<\/script/gi, "<\\/script");

const buildBridge = (
  id: string,
  vars: Record<string, string>,
  scheme: "dark" | "light",
) => `
(function(){
  var ID=${JSON.stringify(id)};
  function applyTheme(v,s){
    var root=document.documentElement;
    if(v){
      for(var key in v){
        if(Object.prototype.hasOwnProperty.call(v,key))root.style.setProperty(key,v[key]);
      }
    }
    var next=s==="dark"?"dark":"light";
    root.style.colorScheme=next;
    root.setAttribute("data-theme",next);
    try{
      window.dispatchEvent(new CustomEvent("themechange",{detail:{theme:next,vars:v||{}}}));
    }catch(e){}
  }
  applyTheme(${JSON.stringify(vars)},${JSON.stringify(scheme)});

  window.addEventListener("message",function(event){
    if(event.source!==parent||!event.data||event.data.id!==ID)return;
    if(event.data.type==="product-theme"){
      applyTheme(event.data.vars,event.data.scheme);
    }
  });

  // Keep in-page #anchor links scrolling the host page instead of opening about:srcdoc#...
  document.addEventListener("click",function(event){
    if(event.defaultPrevented)return;
    var anchor=event.target&&event.target.closest?event.target.closest("a[href]"):null;
    if(!anchor)return;
    var href=anchor.getAttribute("href")||"";
    if(href.charAt(0)!=="#"||href.length<2)return;
    var raw=href.slice(1);
    var targetId=raw;
    try{targetId=decodeURIComponent(raw);}catch(e){}
    var target=document.getElementById(targetId)||document.getElementsByName(targetId)[0];
    if(!target)return;
    event.preventDefault();
    var top=Math.max(0,Math.round(target.getBoundingClientRect().top+window.scrollY));
    parent.postMessage({type:"product-scroll-to",id:ID,top:top},"*");
  });

  var lastHeight=0;
  var rafId=0;
  function measureHeight(){
    var docEl=document.documentElement;
    var body=document.body;
    if(!docEl||!body)return;
    var h=Math.ceil(Math.max(
      docEl.scrollHeight,
      docEl.getBoundingClientRect().height,
      body.scrollHeight,
      body.getBoundingClientRect().top+window.scrollY+body.scrollHeight
    ));
    if(h>0&&h!==lastHeight){
      lastHeight=h;
      parent.postMessage({type:"product-height",id:ID,height:h},"*");
    }
  }
  function scheduleMeasure(){
    if(rafId)return;
    rafId=window.requestAnimationFrame(function(){
      rafId=0;
      measureHeight();
    });
  }
  function start(){
    measureHeight();
    if(typeof ResizeObserver==="function"){
      var ro=new ResizeObserver(scheduleMeasure);
      ro.observe(document.documentElement);
      if(document.body)ro.observe(document.body);
    }
    if(typeof MutationObserver==="function"){
      new MutationObserver(scheduleMeasure).observe(document.documentElement,{
        childList:true,
        subtree:true,
        attributes:true,
        characterData:true
      });
    }
    if(document.fonts&&document.fonts.ready){
      document.fonts.ready.then(scheduleMeasure).catch(function(){});
    }
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);
  else start();
  window.addEventListener("load",scheduleMeasure);
  window.addEventListener("resize",scheduleMeasure);
})();`;

const SAFETY_HEAD = `<meta http-equiv="Content-Security-Policy" content="object-src 'none'; frame-src 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<base href="about:srcdoc" target="_blank">`;

const VIEWPORT = '<meta name="viewport" content="width=device-width,initial-scale=1">';

const buildProductSrcDoc = (
  source: string,
  id: string,
  theme: { vars: Record<string, string>; scheme: "dark" | "light" },
) => {
  const withoutDoctype = source.replace(
    /^((?:\s|<!--[\s\S]*?-->)*)<!doctype\s+html\s*>/i,
    "$1",
  );
  const head = `<meta charset="utf-8">
${VIEWPORT}
${SAFETY_HEAD}
<style>:where(html,body){margin:0;padding:0;}</style>
<script>${safeScript(buildBridge(id, theme.vars, theme.scheme))}</script>`;
  return `<!DOCTYPE html>\n${head}\n${withoutDoctype}`;
};

type ProductHtmlFrameProps = {
  source: string;
  title: string;
  /** Optional minimum height for embedded previews (defaults to full space below the sticky header). */
  minHeight?: string;
  /** Sticky header height subtracted when scrolling to in-page #anchor links (0 when header is hidden). */
  headerOffset?: number;
  /** Optional eager loading hint. */
  eager?: boolean;
};

/**
 * Renders a standalone, author-styled product HTML document in an opaque-origin
 * sandboxed iframe spanning the full width between the site header and footer
 * (or the entire viewport when site chrome is hidden).
 * No site base stylesheet overrides the author's styles, while `data-theme`,
 * `color-scheme`, mirrored CSS variables, and a `themechange` window event stay
 * synchronized live with the header theme toggle.
 */
export default function ProductHtmlFrame({
  source,
  title,
  minHeight = `calc(100dvh - ${HEADER_OFFSET_PX}px)`,
  headerOffset = HEADER_OFFSET_PX,
  eager = true,
}: ProductHtmlFrameProps) {
  const id = useId();
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [srcDoc, setSrcDoc] = useState<string | null>(null);
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    setHeight(null);
    setSrcDoc(buildProductSrcDoc(source, id, readTheme()));
  }, [source, id]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (event.source !== frameRef.current?.contentWindow || !data || data.id !== id) {
        return;
      }

      if (
        data.type === "product-height" &&
        typeof data.height === "number" &&
        Number.isFinite(data.height)
      ) {
        setHeight(Math.min(Math.max(data.height, MIN_FRAME_HEIGHT_PX), MAX_FRAME_HEIGHT_PX));
      }

      if (
        data.type === "product-scroll-to" &&
        typeof data.top === "number" &&
        Number.isFinite(data.top) &&
        frameRef.current
      ) {
        const frameTop =
          frameRef.current.getBoundingClientRect().top + window.scrollY;
        const targetTop = Math.max(0, frameTop + data.top - headerOffset - (headerOffset > 0 ? 12 : 0));
        window.scrollTo({ top: targetTop, behavior: "smooth" });
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [id, headerOffset]);

  useEffect(() => {
    const observer = new MutationObserver(() => {
      syncFrameTheme(frameRef.current, id);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "class", "style"],
    });
    return () => observer.disconnect();
  }, [id]);

  if (srcDoc === null) {
    return (
      <div
        className="w-full bg-[var(--color-background)]"
        style={{ minHeight }}
        aria-busy="true"
      />
    );
  }

  return (
    <iframe
      ref={frameRef}
      title={title ? `${title} — product page` : "Product page"}
      srcDoc={srcDoc}
      onLoad={(event) => syncFrameTheme(event.currentTarget, id)}
      data-product-html-ready={height === null ? undefined : ""}
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-downloads"
      referrerPolicy="no-referrer"
      loading={eager ? "eager" : "lazy"}
      className="block w-full border-0 bg-transparent"
      style={{
        width: "100%",
        minHeight,
        height: height ?? minHeight,
        border: 0,
        display: "block",
        background: "transparent",
        colorScheme: "normal",
      }}
    />
  );
}
