import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card">
      <p className="muted text-sm">404</p>
      <h1 className="mt-1 text-xl font-semibold">nobody here</h1>
      <Link href="/" className="mt-4 inline-block text-sm" style={{ color: "var(--yellow)" }}>
        back
      </Link>
    </div>
  );
}
