import Link from "next/link";

export default function NotFound() {
  return (
    <div className="surface p-6">
      <p className="eyebrow text-neon">404</p>
      <h1 className="display-heading mt-2 text-3xl text-white">Nobody here</h1>
      <Link href="/" className="mt-4 inline-block text-sm font-bold text-neon">
        Back to the wall
      </Link>
    </div>
  );
}
