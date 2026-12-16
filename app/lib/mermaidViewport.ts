const ZOOM_LEVELS = [1, 1.25, 1.5, 2, 3, 4, 6, 8];

function diagramButton(text: string, label: string, onClick: () => void) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.title = label;
  button.setAttribute("aria-label", label);
  button.addEventListener("click", onClick);
  return button;
}

export function addMermaidViewport(block: HTMLElement) {
  const svg = block.querySelector<SVGSVGElement>(":scope > svg");
  if (!svg) return;

  const { x, y, width, height } = svg.viewBox.baseVal;
  if (width <= 0 || height <= 0) return;

  let zoomIndex = 0;
  const view = { x, y, width, height };
  let drag: {
    id: number;
    x: number;
    y: number;
    viewX: number;
    viewY: number;
    scale: number;
  } | undefined;

  const viewport = document.createElement("div");
  viewport.className = "md-mermaid-viewport";
  viewport.tabIndex = -1;
  viewport.setAttribute("role", "group");
  viewport.setAttribute("aria-label", "Diagram. Use arrow keys to pan when zoomed.");

  const controls = document.createElement("div");
  controls.className = "md-mermaid-controls";
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "Diagram controls");

  const zoomOut = diagramButton("−", "Zoom out", () => zoomTo(zoomIndex - 1));
  const zoomIn = diagramButton("+", "Zoom in", () => zoomTo(zoomIndex + 1));
  const reset = diagramButton("Reset", "Reset diagram view", () => zoomTo(0));

  function updateControls() {
    const atFit = zoomIndex === 0;
    zoomOut.setAttribute("aria-disabled", String(atFit));
    zoomIn.setAttribute("aria-disabled", String(zoomIndex === ZOOM_LEVELS.length - 1));
    reset.setAttribute("aria-disabled", String(atFit));
    viewport.tabIndex = atFit ? -1 : 0;
    viewport.toggleAttribute("data-zoomed", !atFit);
  }

  const panTo = (nextX: number, nextY: number) => {
    view.x = Math.max(x, Math.min(nextX, x + width - view.width));
    view.y = Math.max(y, Math.min(nextY, y + height - view.height));
    svg.setAttribute("viewBox", `${view.x} ${view.y} ${view.width} ${view.height}`);
  };

  function zoomTo(index: number) {
    if (index === zoomIndex || index < 0 || index >= ZOOM_LEVELS.length) return;
    const centerX = view.x + view.width / 2;
    const centerY = view.y + view.height / 2;
    zoomIndex = index;
    view.width = width / ZOOM_LEVELS[index];
    view.height = height / ZOOM_LEVELS[index];
    panTo(centerX - view.width / 2, centerY - view.height / 2);
    updateControls();
  }

  viewport.addEventListener("pointerdown", (event) => {
    if (zoomIndex === 0 || drag || event.button !== 0 || (event.target as Element).closest("a")) return;
    const bounds = svg.getBoundingClientRect();
    const scale = Math.max(view.width / bounds.width, view.height / bounds.height);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, viewX: view.x, viewY: view.y, scale };
    viewport.setPointerCapture(event.pointerId);
    viewport.setAttribute("data-dragging", "");
  });

  viewport.addEventListener("pointermove", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    panTo(
      drag.viewX - (event.clientX - drag.x) * drag.scale,
      drag.viewY - (event.clientY - drag.y) * drag.scale,
    );
  });

  viewport.addEventListener("lostpointercapture", (event) => {
    if (drag?.id !== event.pointerId) return;
    drag = undefined;
    viewport.removeAttribute("data-dragging");
  });

  viewport.addEventListener("keydown", (event) => {
    if (zoomIndex === 0 || event.target !== viewport) return;
    const stepX = view.width / 10;
    const stepY = view.height / 10;
    switch (event.key) {
      case "ArrowLeft":
        panTo(view.x - stepX, view.y);
        break;
      case "ArrowRight":
        panTo(view.x + stepX, view.y);
        break;
      case "ArrowUp":
        panTo(view.x, view.y - stepY);
        break;
      case "ArrowDown":
        panTo(view.x, view.y + stepY);
        break;
      default:
        return;
    }
    event.preventDefault();
  });

  updateControls();
  controls.append(zoomOut, zoomIn, reset);
  viewport.append(svg);
  block.append(controls, viewport);
}
