export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  iconLink?: string;
  owners?: { displayName?: string; emailAddress?: string }[];
}

export class DriveAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DriveAuthError';
  }
}

async function handleDriveResponse<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    throw new DriveAuthError('Google Drive session expired. Please sign in with Google again.');
  }
  if (!res.ok) {
    let errMsg = `Google Drive request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error?.message) errMsg = data.error.message;
    } catch {
      // Ignore parse error
    }
    throw new Error(errMsg);
  }
  if (res.status === 204) {
    return {} as T;
  }
  return (await res.json()) as T;
}

export async function listDriveFiles(
  accessToken: string,
  options?: { query?: string; filterType?: 'all' | 'folders' | 'docs' }
): Promise<DriveFile[]> {
  const clauses = ['trashed = false'];
  if (options?.query?.trim()) {
    const safeQ = options.query.trim().replace(/'/g, "\\'");
    clauses.push(`name contains '${safeQ}'`);
  }
  if (options?.filterType === 'folders') {
    clauses.push("mimeType = 'application/vnd.google-apps.folder'");
  } else if (options?.filterType === 'docs') {
    clauses.push("mimeType != 'application/vnd.google-apps.folder'");
  }

  const params = new URLSearchParams({
    pageSize: '40',
    orderBy: 'modifiedTime desc',
    q: clauses.join(' and '),
    fields:
      'files(id,name,mimeType,size,modifiedTime,webViewLink,iconLink,owners(displayName,emailAddress))',
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await handleDriveResponse<{ files?: DriveFile[] }>(res);
  return data.files || [];
}

export async function createDriveFolder(
  accessToken: string,
  folderName: string
): Promise<DriveFile> {
  const res = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,modifiedTime,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );
  return handleDriveResponse<DriveFile>(res);
}

export async function uploadFileToDrive(
  accessToken: string,
  file: File,
  customName?: string,
  description?: string
): Promise<DriveFile> {
  const metadata = {
    name: customName?.trim() || file.name,
    description: description || 'Uploaded from Achievia Education CRM',
  };

  const formData = new FormData();
  formData.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  formData.append('file', file);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: formData,
    }
  );
  return handleDriveResponse<DriveFile>(res);
}

export async function uploadTextFileToDrive(
  accessToken: string,
  filename: string,
  content: string,
  mimeType = 'text/csv'
): Promise<DriveFile> {
  const blob = new Blob([content], { type: mimeType });
  const file = new File([blob], filename, { type: mimeType });
  return uploadFileToDrive(
    accessToken,
    file,
    filename,
    'Exported from Achievia Education CRM'
  );
}

export async function renameDriveFile(
  accessToken: string,
  fileId: string,
  newName: string
): Promise<DriveFile> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,modifiedTime,webViewLink`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: newName }),
    }
  );
  return handleDriveResponse<DriveFile>(res);
}

export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  await handleDriveResponse(res);
}
