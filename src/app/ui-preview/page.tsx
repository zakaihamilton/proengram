import { notFound } from "next/navigation";
import { PreviewGallery } from "@/components/preview-gallery";

export default async function UiPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ screen?: string; scenario?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  return <PreviewGallery initial={await searchParams} />;
}
