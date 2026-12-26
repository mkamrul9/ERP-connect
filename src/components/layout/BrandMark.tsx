/** Two linked blocks: records on one side, people on the other, joined in the middle. */
export default function BrandMark({ size = 30 }: { size?: number }) {
  return <svg className="brand-symbol" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#1f8a78" /><path d="M8 9.5h10M8 16h16M14 22.5h10" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" /></svg>;
}
