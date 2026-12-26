'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
export default function Pagination({ currentPage, totalItems, itemsPerPage, onPageChange }: { currentPage: number; totalItems: number; itemsPerPage: number; onPageChange: (page: number) => void }) {
  const pages = Math.ceil(totalItems / itemsPerPage) || 1;
  if (pages <= 1) return null;
  return <nav className="pagination" aria-label="Pages"><button className="icon-button" onClick={() => onPageChange(currentPage - 1)} disabled={currentPage <= 1} aria-label="Previous page"><ChevronLeft size={18} /></button><span>Page {currentPage} of {pages}</span><button className="icon-button" onClick={() => onPageChange(currentPage + 1)} disabled={currentPage >= pages} aria-label="Next page"><ChevronRight size={18} /></button></nav>;
}
