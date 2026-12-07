import { redirect } from "next/navigation";

export default async function EnrolledBatchPage({
  params,
}: {
  params: Promise<{ batchId: string }>;
}) {
  const { batchId } = await params;
  redirect(`/learn/batch/${batchId}`);
}