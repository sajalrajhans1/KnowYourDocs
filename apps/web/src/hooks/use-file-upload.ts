'use client';

import { type DocumentDetail, hasAllowedExtension, UPLOAD_LIMITS } from '@kb/shared';
import { useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { AccountRequiredError } from '@/lib/auth';
import { useUploadDocument } from '@/lib/queries';

const MB = 1024 * 1024;

/**
 * Upload flow shared by the Documents page, onboarding and the chat "+" button:
 * checks type and size in the browser first (instant feedback, no wasted
 * upload), then lets the API extract the text. Returns the new document.
 */
export function useFileUpload(options: { onUploaded?: (doc: DocumentDetail) => void } = {}) {
  const upload = useUploadDocument();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { onUploaded } = options;

  const uploadFile = useCallback(
    async (file: File): Promise<DocumentDetail | null> => {
      if (!hasAllowedExtension(file.name)) {
        toast.error(`“${file.name}” isn’t supported. Upload a PDF, TXT or Markdown file.`);
        return null;
      }
      if (file.size > UPLOAD_LIMITS.maxBytes) {
        toast.error(`“${file.name}” is ${(file.size / MB).toFixed(1)} MB; the limit is 10 MB.`);
        return null;
      }

      const toastId = toast.loading(`Reading “${file.name}”…`);
      try {
        const doc = await upload.mutateAsync({ file });
        toast.success(`Added “${doc.title}”. Indexing it now.`, { id: toastId });
        onUploaded?.(doc);
        return doc;
      } catch (error) {
        toast.error(
          error instanceof AccountRequiredError
            ? 'Create a free account to upload files.'
            : error instanceof Error
              ? error.message
              : 'Upload failed.',
          { id: toastId },
        );
        return null;
      }
    },
    [upload, onUploaded],
  );

  /** Opens the system file picker (renders nothing until `input` is mounted). */
  const openPicker = useCallback(() => inputRef.current?.click(), []);

  /** Hidden <input type="file">; render it once wherever the hook is used. */
  const input = {
    ref: inputRef,
    type: 'file' as const,
    accept: UPLOAD_LIMITS.accept,
    className: 'hidden',
    'aria-hidden': true,
    tabIndex: -1,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = ''; // allow picking the same file again
      if (file) void uploadFile(file);
    },
  };

  return { uploadFile, openPicker, input, isUploading: upload.isPending };
}
