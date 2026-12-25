export const pdfMargins = {
  document: "Document or browser default",
  standard: "Standard",
  narrow: "Narrow",
  wide: "Wide",
  none: "None",
} as const;

export const pdfPaperSizes = { auto: "Browser default", a4: "A4", letter: "US Letter" } as const;
export const pdfOrientations = { auto: "Browser default", portrait: "Portrait", landscape: "Landscape" } as const;

export type NotePdfOptions = {
  margins: keyof typeof pdfMargins;
  paperSize: keyof typeof pdfPaperSizes;
  orientation: keyof typeof pdfOrientations;
  pageNumbers: boolean;
};

export const defaultNotePdfOptions: NotePdfOptions = {
  margins: "standard",
  paperSize: "auto",
  orientation: "auto",
  pageNumbers: true,
};

export type NoteReaderOptions = {
  showThemeToggle: boolean;
  showAccessibility: boolean;
  allowSelection: boolean;
  pdfPlacement: "hidden" | "top" | "bottom";
  htmlMobileLayout: "responsive" | "original";
  showOutline: boolean;
  htmlView: "default" | "reader" | "standalone";
  pdf: NotePdfOptions;
};

const defaultReader: NoteReaderOptions = {
  showThemeToggle: true,
  showAccessibility: true,
  allowSelection: true,
  pdfPlacement: "hidden",
  htmlMobileLayout: "responsive",
  showOutline: true,
  htmlView: "default",
  pdf: defaultNotePdfOptions,
};

function option<T extends string>(values: Record<T, string>, value: unknown, fallback: T): T {
  return typeof value === "string" && Object.hasOwn(values, value) ? value as T : fallback;
}

export function parseNotePdfOptions(input: unknown): NotePdfOptions {
  const pdf = input && typeof input === "object" ? input as Partial<NotePdfOptions> : {};
  return {
    margins: option(pdfMargins, pdf.margins, defaultNotePdfOptions.margins),
    paperSize: option(pdfPaperSizes, pdf.paperSize, defaultNotePdfOptions.paperSize),
    orientation: option(pdfOrientations, pdf.orientation, defaultNotePdfOptions.orientation),
    pageNumbers: pdf.pageNumbers !== false,
  };
}

export function parseNoteReaderOptions(input: unknown, fullPage: boolean): NoteReaderOptions {
  const options = input && typeof input === "object" ? input as Partial<NoteReaderOptions> & { useReaderLayout?: boolean } : {};
  const htmlView = options.htmlView === "reader" || options.htmlView === "standalone" || options.htmlView === "default"
    ? options.htmlView
    : options.useReaderLayout === true ? "reader" : "default";
  const standalone = htmlView === "standalone" || htmlView === "default" && fullPage;
  return {
    showThemeToggle: options.showThemeToggle !== false,
    showAccessibility: typeof options.showAccessibility === "boolean" ? options.showAccessibility : !standalone,
    allowSelection: options.allowSelection !== false,
    pdfPlacement: options.pdfPlacement === "top" || options.pdfPlacement === "bottom" ? options.pdfPlacement : "hidden",
    htmlMobileLayout: options.htmlMobileLayout === "original" || options.htmlMobileLayout === "responsive"
      ? options.htmlMobileLayout
      : fullPage ? "original" : "responsive",
    showOutline: options.showOutline !== false,
    htmlView,
    pdf: parseNotePdfOptions(options.pdf),
  };
}

export const noteSharingPresets = [
  {
    id: "textbook",
    label: "Textbook",
    description: "Section navigation, a theme switch, and a numbered A4 PDF with wide margins.",
    htmlOnly: false,
    reader: {
      ...defaultReader,
      htmlView: "reader",
      pdfPlacement: "top",
      pdf: { ...defaultNotePdfOptions, margins: "wide", paperSize: "a4", orientation: "portrait" },
    },
  },
  {
    id: "app",
    label: "Simple app",
    description: "Full-page HTML with the desktop layout scaled to fit phones.",
    htmlOnly: true,
    reader: {
      ...defaultReader, htmlView: "standalone", htmlMobileLayout: "original",
      showThemeToggle: false, showOutline: false, showAccessibility: false,
    },
  },
  {
    id: "website",
    label: "Website",
    description: "Full-page HTML that uses the available screen width.",
    htmlOnly: true,
    reader: { ...defaultReader, htmlView: "standalone", showThemeToggle: false, showOutline: false, showAccessibility: false },
  },
  {
    id: "handout",
    label: "Handout",
    description: "A reader with a compact PDF and page numbers turned off.",
    htmlOnly: false,
    reader: {
      ...defaultReader,
      htmlView: "reader",
      showThemeToggle: false,
      showOutline: false,
      pdfPlacement: "top",
      pdf: { ...defaultNotePdfOptions, margins: "narrow", pageNumbers: false },
    },
  },
] satisfies ReadonlyArray<{ id: string; label: string; description: string; htmlOnly: boolean; reader: NoteReaderOptions }>;
