"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FiArrowRight,
  FiBookOpen,
  FiBox,
  FiCheck,
  FiCommand,
  FiCopy,
  FiDownload,
  FiExternalLink,
  FiImage,
  FiMail,
  FiMoon,
  FiSearch,
  FiSun,
  FiUser,
} from "react-icons/fi";

type SearchIndex = {
  posts: { title: string; slug: string; excerpt: string; tags: string[] }[];
  products: { name: string; slug: string; category: string; price: string }[];
};

type CommandAction = {
  id: string;
  group: "Navigation" | "Actions" | "Writing" | "Products";
  label: string;
  hint?: string;
  keywords?: string;
  icon: "nav" | "blog" | "product" | "copy" | "theme" | "cv" | "external" | "user" | "image";
  run: () => void;
};

export default function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [indexData, setIndexData] = useState<SearchIndex | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((prev) => !prev);
      } else if (event.key === "Escape" && open) {
        event.preventDefault();
        setOpen(false);
      }
    };
    const onCustomOpen = () => setOpen(true);

    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("portfolio:open-command-palette", onCustomOpen);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("portfolio:open-command-palette", onCustomOpen);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setActiveIndex(0);
      return;
    }
    window.requestAnimationFrame(() => inputRef.current?.focus());

    if (!indexData) {
      fetch("/api/search")
        .then((res) => (res.ok ? res.json() : null))
        .then((data: SearchIndex | null) => {
          if (data) setIndexData(data);
        })
        .catch(() => undefined);
    }
  }, [open, indexData]);

  const actions = useMemo<CommandAction[]>(() => {
    const navigate = (href: string) => {
      setOpen(false);
      router.push(href);
    };

    const toggleTheme = () => {
      const next =
        document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try {
        localStorage.setItem("portfolio-theme", next);
      } catch {
        // Ignore storage errors
      }
      setOpen(false);
    };

    const copyEmail = async () => {
      try {
        await navigator.clipboard.writeText("hello@latitibabu.com");
        setCopiedEmail(true);
        window.setTimeout(() => {
          setCopiedEmail(false);
          setOpen(false);
        }, 700);
      } catch {
        window.location.href = "mailto:hello@latitibabu.com";
        setOpen(false);
      }
    };

    const base: CommandAction[] = [
      {
        id: "nav-home",
        group: "Navigation",
        label: "Go to Home",
        hint: "/",
        icon: "nav",
        run: () => navigate("/"),
      },
      {
        id: "nav-work",
        group: "Navigation",
        label: "Selected Work & Journey",
        hint: "/#work",
        icon: "nav",
        run: () => navigate("/#work"),
      },
      {
        id: "nav-products",
        group: "Navigation",
        label: "Digital Products & Odoo Apps",
        hint: "/marketplace",
        icon: "product",
        run: () => navigate("/marketplace"),
      },
      {
        id: "nav-blog",
        group: "Navigation",
        label: "Writing & Engineering Blog",
        hint: "/blog",
        icon: "blog",
        run: () => navigate("/blog"),
      },
      {
        id: "nav-graphics",
        group: "Navigation",
        label: "Graphics & Creative Gallery",
        hint: "/graphics",
        icon: "image",
        run: () => navigate("/graphics"),
      },
      {
        id: "nav-about",
        group: "Navigation",
        label: "About Lati Tibabu",
        hint: "/about",
        icon: "user",
        run: () => navigate("/about"),
      },
      {
        id: "act-email",
        group: "Actions",
        label: copiedEmail ? "Copied hello@latitibabu.com!" : "Copy contact email",
        hint: "hello@latitibabu.com",
        keywords: "email contact mail",
        icon: "copy",
        run: () => void copyEmail(),
      },
      {
        id: "act-theme",
        group: "Actions",
        label: "Toggle Dark / Light Theme",
        hint: "Appearance",
        keywords: "dark light mode theme",
        icon: "theme",
        run: toggleTheme,
      },
      {
        id: "act-cv",
        group: "Actions",
        label: "Open Resume / CV (PDF)",
        hint: "/LatiTibabu_CV.pdf",
        keywords: "resume cv pdf",
        icon: "cv",
        run: () => {
          setOpen(false);
          window.open("/LatiTibabu_CV.pdf", "_blank", "noopener,noreferrer");
        },
      },
      {
        id: "act-github",
        group: "Actions",
        label: "Open GitHub Profile",
        hint: "github.com/lati-tibabu",
        keywords: "github code",
        icon: "external",
        run: () => {
          setOpen(false);
          window.open("https://github.com/lati-tibabu", "_blank", "noopener,noreferrer");
        },
      },
      {
        id: "act-upwork",
        group: "Actions",
        label: "Hire on Upwork",
        hint: "External",
        keywords: "upwork freelance hire",
        icon: "external",
        run: () => {
          setOpen(false);
          window.open(
            "https://www.upwork.com/freelancers/~0162435256404567a3?mp_source=share",
            "_blank",
            "noopener,noreferrer",
          );
        },
      },
    ];

    const blogActions: CommandAction[] = (indexData?.posts ?? []).map((post) => ({
      id: `blog-${post.slug}`,
      group: "Writing",
      label: post.title,
      hint: post.tags.slice(0, 2).join(" · ") || "Article",
      keywords: `${post.excerpt} ${post.tags.join(" ")}`,
      icon: "blog",
      run: () => navigate(`/blog/${post.slug}`),
    }));

    const productActions: CommandAction[] = (indexData?.products ?? []).map(
      (product) => ({
        id: `prod-${product.slug}`,
        group: "Products",
        label: product.name,
        hint: `${product.price} · ${product.category}`,
        keywords: product.category,
        icon: "product",
        run: () => navigate(`/marketplace/${product.slug}`),
      }),
    );

    return [...base, ...blogActions, ...productActions];
  }, [indexData, router, copiedEmail]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 14);
    return actions.filter((item) =>
      `${item.label} ${item.hint ?? ""} ${item.keywords ?? ""} ${item.group}`
        .toLowerCase()
        .includes(q),
    );
  }, [actions, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const grouped = filtered.reduce<Record<string, CommandAction[]>>((acc, item) => {
    if (!acc[item.group]) acc[item.group] = [];
    acc[item.group].push(item);
    return acc;
  }, {});

  let flatCursor = -1;

  const renderIcon = (kind: CommandAction["icon"]) => {
    switch (kind) {
      case "blog":
        return <FiBookOpen size={15} />;
      case "product":
        return <FiBox size={15} />;
      case "image":
        return <FiImage size={15} />;
      case "user":
        return <FiUser size={15} />;
      case "copy":
        return copiedEmail ? <FiCheck size={15} className="text-emerald-500" /> : <FiCopy size={15} />;
      case "theme":
        return (
          <>
            <FiMoon size={15} className="dark:hidden" />
            <FiSun size={15} className="hidden dark:inline" />
          </>
        );
      case "cv":
        return <FiDownload size={15} />;
      case "external":
        return <FiExternalLink size={15} />;
      default:
        return <FiArrowRight size={15} />;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-[10005] flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActiveIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActiveIndex((i) =>
              filtered.length ? (i - 1 + filtered.length) % filtered.length : 0,
            );
          } else if (e.key === "Enter" && filtered[activeIndex]) {
            e.preventDefault();
            filtered[activeIndex].run();
          }
        }}
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] shadow-[0_32px_72px_-16px_rgba(0,0,0,0.45)]"
      >
        <div className="flex items-center gap-3 border-b border-[var(--color-surface-border)] px-4 py-3.5">
          <FiSearch className="shrink-0 text-[var(--color-on-surface-variant)]" size={18} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a page, article, product, or action…"
            className="w-full bg-transparent text-sm text-[var(--color-on-surface)] outline-none placeholder:text-[var(--color-on-surface-variant)]"
          />
          <kbd className="rounded border border-[var(--color-surface-border)] bg-[var(--color-surface-container-low)] px-2 py-0.5 font-mono text-[10px] text-[var(--color-on-surface-variant)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-[var(--color-on-surface-variant)]">
              No matching commands or articles for “{query}”.
            </div>
          ) : (
            Object.entries(grouped).map(([group, items]) => (
              <div key={group} className="mb-2 last:mb-0">
                <p className="px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--color-on-surface-variant)]">
                  {group}
                </p>
                {items.map((item) => {
                  flatCursor += 1;
                  const idx = flatCursor;
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={item.run}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
                        isActive
                          ? "bg-[var(--color-on-surface)] text-[var(--color-background)]"
                          : "text-[var(--color-on-surface)] hover:bg-[var(--color-surface-container-low)]"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <span className="shrink-0 opacity-80">{renderIcon(item.icon)}</span>
                        <span className="truncate font-medium">{item.label}</span>
                      </span>
                      {item.hint && (
                        <span
                          className={`max-w-[180px] shrink-0 truncate font-mono text-[11px] ${
                            isActive
                              ? "opacity-75"
                              : "text-[var(--color-on-surface-variant)]"
                          }`}
                        >
                          {item.hint}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-surface-border)] bg-[var(--color-surface-container-low)] px-4 py-2.5 font-mono text-[11px] text-[var(--color-on-surface-variant)]">
          <span className="inline-flex items-center gap-1.5">
            <FiCommand size={12} /> ↑↓ navigate · ↵ select
          </span>
          <span className="inline-flex items-center gap-1">
            <FiMail size={12} /> hello@latitibabu.com
          </span>
        </div>
      </div>
    </div>
  );
}

