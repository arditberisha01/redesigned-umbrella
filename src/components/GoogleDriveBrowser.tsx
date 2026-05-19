import { useState, useEffect, FormEvent } from 'react';
import { Search, Cloud, RefreshCw, Film, Lock, CheckCircle, FileVideo, AlertCircle } from 'lucide-react';
import { auth, googleProvider, signInWithPopup, getCachedAccessToken, setCachedAccessToken } from '../lib/firebase';
import { GoogleAuthProvider } from 'firebase/auth';

interface GoogleDriveBrowserProps {
  onSelectVideo: (file: File, url: string) => void;
  onError: (msg: string | null) => void;
}

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  thumbnailLink?: string;
}

export default function GoogleDriveBrowser({ onSelectVideo, onError }: GoogleDriveBrowserProps) {
  const [token, setToken] = useState<string | null>(getCachedAccessToken());
  const [loading, setLoading] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  // Sync token state on mount or change
  useEffect(() => {
    const currentToken = getCachedAccessToken();
    setToken(currentToken);
    if (currentToken) {
      fetchFiles(currentToken);
    }
  }, []);

  const fetchFiles = async (accessToken: string, queryText: string = '') => {
    setLoadingFiles(true);
    setLocalError(null);
    try {
      let q = "mimeType contains 'video/' and trashed = false";
      if (queryText) {
        const sanitized = queryText.replace(/'/g, "\\'");
        q += ` and name contains '${sanitized}'`;
      }
      
      const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,mimeType,size,thumbnailLink)&pageSize=40`;
      
      const res = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      });

      if (!res.ok) {
        if (res.status === 401) {
          // Token expired
          setCachedAccessToken(null);
          setToken(null);
          throw new Error('Authorized session expired. Please connect again.');
        }
        throw new Error(`Google Drive API error: code ${res.status}`);
      }

      const data = await res.json();
      setFiles(data.files || []);
    } catch (err: any) {
      setLocalError(err?.message || 'Failed to list files.');
    } finally {
      setLoadingFiles(false);
    }
  };

  const handleConnectDrive = async () => {
    setLoading(true);
    setLocalError(null);
    onError(null);
    try {
      if (auth) {
        const result = await signInWithPopup(auth, googleProvider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (credential?.accessToken) {
          setCachedAccessToken(credential.accessToken);
          setToken(credential.accessToken);
          fetchFiles(credential.accessToken);
        } else {
          throw new Error('Failed to retrieve access token from Google.');
        }
      } else {
        throw new Error('Firebase Authentication is not initialized or offline.');
      }
    } catch (err: any) {
      const msg = err?.message || 'Sign in failed.';
      setLocalError(msg);
      onError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (token) {
      fetchFiles(token, searchQuery);
    }
  };

  const handleSelectFile = async (fileId: string, fileName: string) => {
    if (downloadingFileId) return;
    setDownloadingFileId(fileId);
    setLocalError(null);
    onError(null);

    try {
      const activeToken = getCachedAccessToken();
      if (!activeToken) {
        throw new Error('Active session expired. Please connect again.');
      }

      // Download the media
      const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
        headers: {
          'Authorization': `Bearer ${activeToken}`
        }
      });

      if (!res.ok) {
        throw new Error(`Failed download request: code ${res.status}`);
      }

      const blob = await res.blob();
      
      // Limit to 50MB exactly matching user-limits
      if (blob.size > 50 * 1024 * 1024) {
        throw new Error('File size exceeds our 50MB visual analytical capability.');
      }

      const fileObj = new File([blob], fileName, { type: blob.type });
      const localUrl = URL.createObjectURL(blob);
      onSelectVideo(fileObj, localUrl);
    } catch (err: any) {
      setLocalError(err?.message || 'Download was interrupted.');
      onError(err?.message || 'Google Drive extraction failed.');
    } finally {
      setDownloadingFileId(null);
    }
  };

  const formatSize = (bytesStr?: string) => {
    if (!bytesStr) return 'Unknown size';
    const bytes = parseInt(bytesStr, 10);
    if (isNaN(bytes)) return 'Unknown size';
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(1)} MB`;
  };

  if (!token) {
    return (
      <div className="border border-white/10 bg-[#0A0A0C] p-6 rounded-xl text-center space-y-4">
        <div className="w-12 h-12 bg-cyan-500/15 rounded-full flex items-center justify-center mx-auto text-cyan-400">
          <Cloud className="h-6 w-6" />
        </div>
        <div className="max-w-sm mx-auto space-y-2">
          <h4 className="text-white text-xs font-bold uppercase tracking-wider">Connect Google Drive</h4>
          <p className="text-slate-400 text-[11px] leading-relaxed">
            Authorize direct access to your Google Drive Workspace to choose, import, and grade live video footage. Access is entirely secure and read-only.
          </p>
        </div>
        <button
          type="button"
          onClick={handleConnectDrive}
          disabled={loading}
          className="bg-white text-black hover:bg-cyan-400 disabled:opacity-50 text-[10px] font-bold py-2.5 px-6 rounded-md uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors shadow-lg"
        >
          {loading ? (
            <>
              <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Connecting...
            </>
          ) : (
            <>
              <Lock className="h-3.5 w-3.5 text-black" /> Click to Connect Drive
            </>
          )}
        </button>
        {localError && (
          <p className="text-red-400 font-mono text-[10px] uppercase">{localError}</p>
        )}
      </div>
    );
  }

  return (
    <div className="border border-white/10 bg-[#0A0A0C] p-4 rounded-xl space-y-4">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-b border-white/5 pb-3">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-green-500 animate-pulse"></div>
          <span className="text-white text-[11px] font-bold font-mono uppercase tracking-tight">WORKSPACE DRIVE IS ACTIVE</span>
        </div>
        <button
          type="button"
          onClick={() => fetchFiles(token, searchQuery)}
          disabled={loadingFiles}
          className="text-slate-400 hover:text-cyan-400 text-[10px] font-mono flex items-center gap-1 cursor-pointer"
        >
          <RefreshCw className={`h-3 w-3 ${loadingFiles ? 'animate-spin' : ''}`} /> Sync Drive
        </button>
      </div>

      <form onSubmit={handleSearchSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            placeholder="Search matching movie clips (mp4, mov, avi)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[#0F0F12] border border-white/10 rounded pl-8 pr-3 py-2 text-white text-xs placeholder-slate-600 focus:outline-none focus:border-cyan-500"
          />
        </div>
        <button
          type="submit"
          className="bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/25 px-4 text-xs font-mono rounded cursor-pointer"
        >
          Find
        </button>
      </form>

      {localError && (
        <div className="border border-red-950/40 bg-red-950/20 p-2.5 rounded text-red-400 text-[10px] flex items-start gap-1.5 leading-snug">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{localError}</span>
        </div>
      )}

      {loadingFiles ? (
        <div className="py-12 text-center space-y-2">
          <RefreshCw className="h-6 w-6 text-cyan-400 animate-spin mx-auto" />
          <p className="text-slate-500 text-[10px] font-mono uppercase tracking-widest">Retrieving video files list...</p>
        </div>
      ) : files.length === 0 ? (
        <div className="py-12 border border-dashed border-white/5 rounded-lg text-center bg-[#070709] space-y-2">
          <FileVideo className="h-6 w-6 text-slate-600 mx-auto" />
          <p className="text-slate-400 text-xs">No video footage files found.</p>
          <p className="text-slate-500 text-[10px] max-w-[280px] mx-auto leading-relaxed">
            Upload some MP4, MOV, or AVI references to your Google Drive to load them.
          </p>
        </div>
      ) : (
        <div className="max-h-48 overflow-y-auto border border-white/5 rounded-lg bg-[#070709]/80 divide-y divide-white/5 pr-1 text-left">
          {files.map((file) => {
            const isDownloading = downloadingFileId === file.id;
            const sizeNum = file.size ? parseInt(file.size, 10) : 0;
            const isTooLarge = sizeNum > 50 * 1024 * 1024;

            return (
              <div
                key={file.id}
                className={`p-2.5 flex items-center justify-between text-left group transition-colors ${
                  isDownloading ? 'bg-cyan-500/5' : 'hover:bg-white/5'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="p-1.5 rounded bg-slate-800/80 text-cyan-400 shrink-0">
                    <Film className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-white text-xs font-sans truncate font-medium group-hover:text-cyan-400 transition-colors">
                      {file.name}
                    </p>
                    <p className="text-slate-500 text-[9px] font-mono uppercase tracking-wider mt-0.5">
                      {formatSize(file.size)} • {file.mimeType.replace('video/', '')}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isDownloading || isTooLarge}
                  onClick={() => handleSelectFile(file.id, file.name)}
                  className={`ml-2 px-3 py-1.5 rounded text-[10px] font-bold font-mono uppercase tracking-tight transition-all cursor-pointer ${
                    isTooLarge
                      ? 'bg-red-950/20 text-red-400 border border-red-900/40 cursor-not-allowed opacity-60'
                      : isDownloading
                      ? 'bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 animate-pulse'
                      : 'bg-[#0F0F12] border border-white/10 hover:border-cyan-400 hover:text-cyan-400 text-slate-300'
                  }`}
                >
                  {isTooLarge ? 'TOO LARGE (>50MB)' : isDownloading ? 'STREAMING...' : 'SELECT'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
