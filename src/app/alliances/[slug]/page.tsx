import AllianceWorkspace from '@/components/alliances/AllianceWorkspace';

export default async function AlliancePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <AllianceWorkspace slug={slug} />;
}
