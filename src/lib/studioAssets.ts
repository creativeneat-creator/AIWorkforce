import { apiFetch } from './supabaseClient';

export async function uploadStudioAssetToR2(
  organizationId: string,
  file: File | Blob,
  filename?: string,
): Promise<{ assetUrl: string; fileKey: string; storageBackend: 'r2' | 'local_file' }> {
  const form = new FormData();
  form.append('organizationId', organizationId);
  if (file instanceof File) {
    form.append('file', file, filename || file.name);
  } else {
    form.append('file', file, filename || 'studio-asset.jpg');
  }
  const res = await apiFetch<{
    ok: boolean;
    assetUrl: string;
    fileKey: string;
    storageBackend: 'r2' | 'local_file';
  }>('/api/studios/assets/upload', {
    method: 'POST',
    body: form,
    skipConfirm: true,
  });
  return {
    assetUrl: res.assetUrl,
    fileKey: res.fileKey,
    storageBackend: res.storageBackend,
  };
}
