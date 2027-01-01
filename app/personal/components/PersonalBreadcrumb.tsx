import Link from "next/link";
import { FiChevronRight } from "react-icons/fi";

export type BreadcrumbItem = {
  label: string;
  href?: string;
};

/** Backtracing breadcrumb trail for personal management pages (excluding Finance). */
export default function PersonalBreadcrumb({
  items,
  className = "",
}: {
  items: BreadcrumbItem[];
  className?: string;
}) {
  const trail: BreadcrumbItem[] = [{ label: "Dashboard", href: "/personal" }, ...items];

  return (
    <nav aria-label="Breadcrumb" className={`pw-breadcrumb${className ? ` ${className}` : ""}`}>
      <ol>
        {trail.map((item, index) => {
          const isLast = index === trail.length - 1;
          return (
            <li key={`${item.href ?? item.label}-${index}`}>
              {index > 0 && (
                <FiChevronRight className="pw-breadcrumb-sep" size={13} aria-hidden="true" />
              )}
              {!isLast && item.href ? (
                <Link href={item.href}>{item.label}</Link>
              ) : (
                <span aria-current={isLast ? "page" : undefined}>{item.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
