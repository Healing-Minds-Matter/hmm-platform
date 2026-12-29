-- HMM-554: digital certificate PDFs are saved to pdfs/{holder_id}/{certificate_id}/
-- (lib/certificate-issue.server.ts), a folder the existing read rule
-- (20261116000003) doesn't cover, so the app couldn't open them.
--
-- Same shape as that rule: a PDF is readable only through a certificate the
-- caller can already see (RLS on public.certificates applies inside the
-- sub-query), whose pdf_path is this file and whose holder owns the folder.
-- In practice: the holder, their club's Champion and Super Admins.
-- Read only; uploads stay with the server.

DROP POLICY IF EXISTS "certification files: read a certificate's PDF" ON storage.objects;
CREATE POLICY "certification files: read a certificate's PDF" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'certification-files'
    AND (storage.foldername(name))[1] = 'pdfs'
    AND EXISTS (SELECT 1 FROM public.certificates c
                WHERE c.pdf_path = storage.objects.name
                  AND c.holder_id::text = (storage.foldername(storage.objects.name))[2])
  );
