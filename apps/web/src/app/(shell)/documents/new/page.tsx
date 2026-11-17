'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { DocumentEditor } from '@/components/documents/document-editor';
import { useCreateDocument } from '@/lib/queries';

export default function NewDocumentPage() {
  const router = useRouter();
  const create = useCreateDocument();

  return (
    <div className="mx-auto max-w-3xl px-4 pt-16 pb-12 sm:px-6">
      <Link
        href="/documents"
        className="mb-4 inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
      >
        <ArrowLeft className="h-4 w-4" /> Documents
      </Link>
      <h1 className="mb-6 font-serif text-[30px] leading-tight text-zinc-50">New document</h1>
      <DocumentEditor
        submitLabel="Create document"
        saving={create.isPending}
        onCancel={() => router.push('/documents')}
        onSubmit={(value) =>
          create.mutate(value, {
            onSuccess: (doc) => {
              toast.success('Document created. Indexing in the background…');
              router.replace(`/documents/${doc.id}`);
            },
            onError: (error) => toast.error(error.message),
          })
        }
      />
    </div>
  );
}
