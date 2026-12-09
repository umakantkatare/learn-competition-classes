import { LiveClassList } from "@/components/live-class/live-class-list";

export default function TeacherLiveClassesPage() {
  return (
    <section className="mx-auto w-full max-w-(--max-width-content) space-y-5 p-4 sm:p-6">
      <header>
        <h1 className="text-xl font-semibold sm:text-2xl">Live Classes</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Review assigned sessions and start your classes.
        </p>
      </header>
      <LiveClassList />
    </section>
  );
}
