interface ReviewPageProps {
  params: Promise<{ id: string }>;
}

export default async function ReviewPage({ params }: ReviewPageProps) {
  const { id } = await params;
  return (
    <main className="min-h-screen p-8">
      <h1 className="text-2xl font-bold">Review Invoice</h1>
      <p className="text-gray-500 mt-2">Invoice ID: {id}</p>
      <p className="text-gray-500">Sprint 2 — UI coming soon.</p>
    </main>
  );
}
