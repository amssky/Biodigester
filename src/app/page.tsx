import Link from 'next/link';
export default function Home() {
  return (
    <main className="p-10">
      <h1 className="text-3xl font-bold text-blue-500">Halo Next.js</h1>
      <Link href="/about" className="text-blue-700 underline mt-4 block">
        Ke halaman About
      </Link>
    </main>
  );
}
