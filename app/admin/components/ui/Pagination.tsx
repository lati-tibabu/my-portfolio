"use client";

import { FiChevronLeft, FiChevronRight } from "react-icons/fi";
import Button from "./Button";

export type PaginationProps = {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
};

export default function Pagination({
  page,
  pageCount,
  onPageChange,
}: PaginationProps) {
  if (pageCount <= 1) {
    return null;
  }

  return (
    <nav className="studio-pagination" aria-label="List pagination">
      <span>
        Page {page} of {pageCount}
      </span>
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          <FiChevronLeft aria-hidden /> Previous
        </Button>
        <Button
          size="sm"
          disabled={page >= pageCount}
          onClick={() => onPageChange(Math.min(pageCount, page + 1))}
        >
          Next <FiChevronRight aria-hidden />
        </Button>
      </div>
    </nav>
  );
}