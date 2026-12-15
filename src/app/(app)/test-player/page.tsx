import { createNoIndexMetadata } from "@/lib/seo";

export const metadata = createNoIndexMetadata("Bunny Stream Player Test");

export default function TestPlayerPage() {
  return (
    <main className="mx-auto max-w-5xl p-6">
      <h1 className="mb-4 text-xl font-semibold">Bunny Stream Player Test</h1>
      <p className="text-sm text-muted-foreground">
        Secure playback is available from an enrolled lesson.
      </p>
    </main>
  );
}
