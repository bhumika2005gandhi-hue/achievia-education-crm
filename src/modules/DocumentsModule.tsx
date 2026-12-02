import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  LogOut,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { ConfirmModal, EmptyState, Modal, StatusBadge } from '../components/UI';
import { formatDate, toLocalYMD } from '../data/seedData';
import { clearCachedToken, getAccessToken } from '../services/googleAuth';
import {
  createDriveFolder,
  deleteDriveFile,
  DriveAuthError,
  DriveFile,
  listDriveFiles,
  renameDriveFile,
  uploadFileToDrive,
  uploadTextFileToDrive,
} from '../services/googleDrive';
import { CrmDatabase } from '../types/crm';

function formatFileSize(bytesStr?: string): string {
  const bytes = Number(bytesStr);
  if (!bytes || Number.isNaN(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileTypeLabel(mimeType: string): string {
  if (mimeType === 'application/vnd.google-apps.folder') return 'Folder';
  if (mimeType === 'application/vnd.google-apps.document') return 'Google Doc';
  if (mimeType === 'application/vnd.google-apps.spreadsheet') return 'Google Sheet';
  if (mimeType === 'application/vnd.google-apps.presentation') return 'Google Slides';
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType.startsWith('image/')) return 'Image';
  if (mimeType.includes('csv')) return 'CSV';
  return 'File';
}

export function DocumentsModule({
  db,
  setDb,
  notify,
  pushActivity,
  globalSearch,
  googleUser,
  needsAuth,
  isLoggingIn,
  onGoogleLogin,
  onGoogleLogout,
  onRequireReauth,
}: {
  db: CrmDatabase;
  setDb: React.Dispatch<React.SetStateAction<CrmDatabase>>;
  notify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
  pushActivity: (
    type: 'lead' | 'student' | 'admission' | 'followup' | 'campaign' | 'fee' | 'user' | 'drive',
    message: string,
    actor?: string
  ) => CrmDatabase['activities'][0];
  globalSearch: string;
  googleUser: User | null;
  needsAuth: boolean;
  isLoggingIn: boolean;
  onGoogleLogin: () => Promise<void>;
  onGoogleLogout: () => Promise<void>;
  onRequireReauth: () => void;
}) {
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'folders' | 'docs'>('all');

  // Create Folder modal & confirmation
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [folderName, setFolderName] = useState('Achievia Student Documents');

  // Upload File modal & confirmation
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [customFileName, setCustomFileName] = useState('');
  const [associatedStudent, setAssociatedStudent] = useState('');

  // Export CRM Snapshot confirmation
  const [exportConfirmOpen, setExportConfirmOpen] = useState(false);

  // Rename File modal (with explicit confirmation)
  const [renameTarget, setRenameTarget] = useState<DriveFile | null>(null);
  const [renameValue, setRenameValue] = useState('');

  // Delete File confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<DriveFile | null>(null);
  const [mutating, setMutating] = useState(false);

  const loadFiles = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) {
      onRequireReauth();
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const q = (searchQuery || globalSearch).trim();
      const result = await listDriveFiles(token, { query: q, filterType });
      setFiles(result);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearCachedToken();
        onRequireReauth();
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load Google Drive files.');
      }
    } finally {
      setLoading(false);
    }
  }, [searchQuery, globalSearch, filterType, onRequireReauth]);

  useEffect(() => {
    if (!needsAuth) {
      loadFiles();
    } else {
      setFiles([]);
    }
  }, [needsAuth, loadFiles]);

  async function handleConfirmCreateFolder(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = folderName.trim();
    if (!trimmed) return;
    const token = await getAccessToken();
    if (!token) {
      onRequireReauth();
      return;
    }
    setMutating(true);
    try {
      await createDriveFolder(token, trimmed);
      setDb((prev) => ({
        ...prev,
        activities: [
          pushActivity('drive', `Created Google Drive folder "${trimmed}"`),
          ...prev.activities,
        ],
      }));
      notify(`Folder "${trimmed}" created in Google Drive.`);
      setFolderModalOpen(false);
      await loadFiles();
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearCachedToken();
        onRequireReauth();
      }
      notify(err instanceof Error ? err.message : 'Failed to create folder.', 'error');
    } finally {
      setMutating(false);
    }
  }

  async function handleConfirmUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      notify('Select a file to upload.', 'error');
      return;
    }
    const token = await getAccessToken();
    if (!token) {
      onRequireReauth();
      return;
    }
    setMutating(true);
    try {
      const targetName = associatedStudent
        ? `${associatedStudent} - ${customFileName.trim() || selectedFile.name}`
        : customFileName.trim() || selectedFile.name;
      await uploadFileToDrive(
        token,
        selectedFile,
        targetName,
        associatedStudent
          ? `Student Document for ${associatedStudent} (Achievia Education CRM)`
          : 'Uploaded from Achievia Education CRM'
      );
      setDb((prev) => ({
        ...prev,
        activities: [
          pushActivity('drive', `Uploaded "${targetName}" to Google Drive`),
          ...prev.activities,
        ],
      }));
      notify(`Uploaded "${targetName}" to Google Drive.`);
      setUploadModalOpen(false);
      setSelectedFile(null);
      setCustomFileName('');
      setAssociatedStudent('');
      await loadFiles();
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearCachedToken();
        onRequireReauth();
      }
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setMutating(false);
    }
  }

  async function handleConfirmExportLeads() {
    const token = await getAccessToken();
    if (!token) {
      onRequireReauth();
      return;
    }
    setMutating(true);
    try {
      const headers = [
        'Student Name',
        'Phone',
        'Email',
        'City',
        'Course',
        'Year',
        'Source',
        'Priority',
        'Status',
        'Telecaller',
        'Next Follow-up',
      ];
      const rows = db.leads.map((l) =>
        [
          l.studentName,
          l.phone,
          l.email,
          l.city,
          l.interestedCourse,
          l.admissionYear,
          l.leadSource,
          l.priority,
          l.leadStatus,
          l.assignedTelecaller,
          l.nextFollowUpDate,
        ]
          .map((cell) => `"${String(cell || '').replace(/"/g, '""')}"`)
          .join(',')
      );
      const csv = [headers.join(','), ...rows].join('\n');
      const filename = `Achievia-Leads-Snapshot-${toLocalYMD(new Date())}.csv`;
      await uploadTextFileToDrive(token, filename, csv, 'text/csv');
      setDb((prev) => ({
        ...prev,
        activities: [
          pushActivity('drive', `Saved CRM snapshot "${filename}" to Google Drive`),
          ...prev.activities,
        ],
      }));
      notify(`Saved "${filename}" to your Google Drive.`);
      setExportConfirmOpen(false);
      await loadFiles();
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearCachedToken();
        onRequireReauth();
      }
      notify(err instanceof Error ? err.message : 'Failed to export snapshot to Drive.', 'error');
    } finally {
      setMutating(false);
    }
  }

  async function handleConfirmRename(e: React.FormEvent) {
    e.preventDefault();
    if (!renameTarget || !renameValue.trim()) return;
    const token = await getAccessToken();
    if (!token) {
      onRequireReauth();
      return;
    }
    setMutating(true);
    try {
      await renameDriveFile(token, renameTarget.id, renameValue.trim());
      setDb((prev) => ({
        ...prev,
        activities: [
          pushActivity(
            'drive',
            `Renamed Google Drive file "${renameTarget.name}" to "${renameValue.trim()}"`
          ),
          ...prev.activities,
        ],
      }));
      notify(`Renamed file to "${renameValue.trim()}".`);
      setRenameTarget(null);
      await loadFiles();
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearCachedToken();
        onRequireReauth();
      }
      notify(err instanceof Error ? err.message : 'Rename failed.', 'error');
    } finally {
      setMutating(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const token = await getAccessToken();
    if (!token) {
      onRequireReauth();
      return;
    }
    setMutating(true);
    try {
      await deleteDriveFile(token, deleteTarget.id);
      setDb((prev) => ({
        ...prev,
        activities: [
          pushActivity('drive', `Deleted "${deleteTarget.name}" from Google Drive`),
          ...prev.activities,
        ],
      }));
      notify(`Deleted "${deleteTarget.name}" from Google Drive.`, 'info');
      setDeleteTarget(null);
      await loadFiles();
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearCachedToken();
        onRequireReauth();
      }
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setMutating(false);
    }
  }

  if (needsAuth) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Student Documents & Google Drive</h2>
          <p className="text-xs text-slate-500">
            Connect your Google account to browse student admission documents, upload files, and save CRM backups directly to Google Drive.
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-8 sm:p-10 max-w-2xl">
          <div className="w-12 h-12 rounded-xl bg-navy-50 text-navy-800 flex items-center justify-center mb-4">
            <HardDrive className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-navy-900">Connect Google Drive</h3>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Sign in with your Google account to access your Drive files, organize student application folders, upload transcripts, and save CRM snapshots.
          </p>
          <div className="mt-6">
            <GoogleSignInButton
              onClick={onGoogleLogin}
              disabled={isLoggingIn}
              label={isLoggingIn ? 'Connecting to Google...' : 'Sign in with Google'}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Connected Account */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Student Documents & Google Drive</h2>
          <p className="text-xs text-slate-500">
            Connected as{' '}
            <strong className="text-navy-900">
              {googleUser?.displayName || googleUser?.email || 'Google Account'}
            </strong>
            {googleUser?.email ? ` (${googleUser.email})` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setExportConfirmOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-navy-900 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-teal-700" /> Save Leads CSV to Drive
          </button>
          <button
            type="button"
            onClick={() => setFolderModalOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-navy-900 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4 text-navy-800" /> New Folder
          </button>
          <button
            type="button"
            onClick={() => setUploadModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Upload className="w-4 h-4" /> Upload File
          </button>
          <button
            type="button"
            onClick={onGoogleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-600 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" /> Disconnect
          </button>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search files and folders in Google Drive..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 border border-slate-200">
            {(
              [
                { id: 'all', label: 'All Files' },
                { id: 'folders', label: 'Folders' },
                { id: 'docs', label: 'Documents' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilterType(opt.id)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  filterType === opt.id
                    ? 'bg-white text-navy-900 shadow-xs'
                    : 'text-slate-600 hover:text-navy-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={loadFiles}
            disabled={loading}
            aria-label="Refresh Drive files"
            className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* Drive Files Table */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="p-4 flex items-center justify-between animate-pulse">
              <div className="h-4 bg-slate-200 rounded w-1/3" />
              <div className="h-4 bg-slate-100 rounded w-24" />
            </div>
          ))}
        </div>
      ) : files.length === 0 ? (
        <EmptyState
          title="No Google Drive files found"
          description="Upload a student document, create a folder, or save a CRM leads snapshot to Google Drive."
          action={
            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700"
            >
              Upload First File
            </button>
          }
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">File Name</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4 text-right">Size</th>
                  <th className="py-3 px-4">Last Modified</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {files.map((file) => {
                  const isFolder = file.mimeType === 'application/vnd.google-apps.folder';
                  return (
                    <tr key={file.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {isFolder ? (
                            <Folder className="w-4 h-4 text-teal-700 shrink-0" />
                          ) : (
                            <FileText className="w-4 h-4 text-navy-700 shrink-0" />
                          )}
                          <span className="font-semibold text-navy-900 truncate max-w-md">
                            {file.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge
                          label={getFileTypeLabel(file.mimeType)}
                          tone={isFolder ? 'teal' : 'navy'}
                        />
                      </td>
                      <td className="py-3 px-4 text-right text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatFileSize(file.size)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {file.modifiedTime ? formatDate(file.modifiedTime.slice(0, 10)) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {file.webViewLink && (
                            <a
                              href={file.webViewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-semibold text-navy-800 hover:bg-slate-100 transition-colors"
                            >
                              Open <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setRenameTarget(file);
                              setRenameValue(file.name);
                            }}
                            aria-label={`Rename ${file.name}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-navy-900 hover:bg-slate-100 transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(file)}
                            aria-label={`Delete ${file.name}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Folder Confirmation Modal */}
      <Modal
        open={folderModalOpen}
        onClose={() => setFolderModalOpen(false)}
        title="Confirm New Google Drive Folder"
        subtitle="Creates a new folder in your connected Google Drive"
        size="sm"
      >
        <form onSubmit={handleConfirmCreateFolder} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Folder Name *
            </label>
            <input
              required
              type="text"
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:outline-none"
            />
          </div>
          <p className="text-xs text-slate-500">
            Proceeding will create the folder <strong>{folderName || '...'}</strong> in your Google Drive.
          </p>
          <div className="pt-3 flex justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setFolderModalOpen(false)}
              className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutating}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-60"
            >
              {mutating ? 'Creating...' : 'Confirm & Create'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Upload File Confirmation Modal */}
      <Modal
        open={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        title="Upload Document to Google Drive"
        subtitle="Confirm file details before uploading to your Google Drive"
        size="md"
      >
        <form onSubmit={handleConfirmUpload} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Select File *
            </label>
            <input
              required
              type="file"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setSelectedFile(f);
                if (f && !customFileName) setCustomFileName(f.name);
              }}
              className="w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-navy-50 file:text-navy-900 hover:file:bg-navy-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Associate with Student (optional)
            </label>
            <select
              value={associatedStudent}
              onChange={(e) => setAssociatedStudent(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">General CRM Document</option>
              {db.students.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name} ({s.studentCode})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Document Name in Drive
            </label>
            <input
              type="text"
              value={customFileName}
              onChange={(e) => setCustomFileName(e.target.value)}
              placeholder="Original filename will be used"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          {selectedFile && (
            <p className="text-xs text-slate-500">
              Confirm uploading <strong>{selectedFile.name}</strong> to your Google Drive.
            </p>
          )}
          <div className="pt-3 flex justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setUploadModalOpen(false)}
              className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutating || !selectedFile}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-60"
            >
              {mutating ? 'Uploading...' : 'Confirm & Upload'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Export Leads Snapshot Confirmation Modal */}
      <Modal
        open={exportConfirmOpen}
        onClose={() => setExportConfirmOpen(false)}
        title="Save CRM Leads Snapshot to Google Drive"
        size="sm"
      >
        <p className="text-sm text-slate-600 leading-relaxed">
          This will create a new CSV file{' '}
          <strong>Achievia-Leads-Snapshot-{toLocalYMD(new Date())}.csv</strong> containing{' '}
          <strong className="tabular-nums">{db.leads.length}</strong> lead records in your Google Drive.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => setExportConfirmOpen(false)}
            className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={mutating}
            onClick={handleConfirmExportLeads}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-60"
          >
            {mutating ? 'Saving...' : 'Confirm & Save'}
          </button>
        </div>
      </Modal>

      {/* Rename File Confirmation Modal */}
      <Modal
        open={!!renameTarget}
        onClose={() => setRenameTarget(null)}
        title="Confirm Rename Google Drive File"
        subtitle={renameTarget ? `Current name: ${renameTarget.name}` : ''}
        size="sm"
      >
        <form onSubmit={handleConfirmRename} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">New Name *</label>
            <input
              required
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <p className="text-xs text-slate-500">
            Proceeding will rename <strong>{renameTarget?.name}</strong> in your Google Drive.
          </p>
          <div className="pt-3 flex justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setRenameTarget(null)}
              className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutating}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-60"
            >
              {mutating ? 'Renaming...' : 'Confirm Rename'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete File Confirmation Modal */}
      <ConfirmModal
        open={!!deleteTarget}
        title="Delete File from Google Drive"
        message={`Are you sure you want to permanently delete "${deleteTarget?.name}" from your Google Drive? This action cannot be undone.`}
        confirmLabel={mutating ? 'Deleting...' : 'Delete File'}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
