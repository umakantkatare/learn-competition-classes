import SubjectForm from "@/components/subjects/subject-form";
import SubjectList from "@/components/subjects/subject-list";

export default function SubjectsPage() {
  return (
    <div className="space-y-6 p-6">
      <SubjectForm />
      <SubjectList />
    </div>
  );
}
