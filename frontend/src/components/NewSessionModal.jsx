import React, { useState, useRef, useEffect } from 'react';
import { X, Upload as UploadIcon, FileText, Sparkles, Loader2 } from 'lucide-react';
import { truncateMiddle } from '../utils/formatters';

export default function NewSessionModal({
  isOpen,
  onClose,
  onUpload,
  folders = [],
  isProcessing
}) {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [sessionTitle, setSessionTitle] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState('default');
  const fileInputRef = useRef(null);

  // Clear inputs whenever modal closes or resets
  useEffect(() => {
    if (!isOpen) {
      setSelectedFiles([]);
      setSessionTitle('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDrag = (e) => {
    if (isProcessing) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    if (isProcessing) return;
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const newFiles = Array.from(e.dataTransfer.files);
      setSelectedFiles(prev => [...prev, ...newFiles]);
    }
  };

  const handleChange = (e) => {
    if (isProcessing) return;
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      const newFiles = Array.from(e.target.files);
      setSelectedFiles(prev => [...prev, ...newFiles]);
    }
  };

  const handleRemoveFile = (indexToRemove, e) => {
    if (isProcessing) return;
    e.stopPropagation();
    setSelectedFiles(prev => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (selectedFiles.length > 0 && onUpload && !isProcessing) {
      onUpload(selectedFiles, selectedFolderId, sessionTitle);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in font-sans-ui">
      <div className="bg-white dark:bg-[#1c1c1c] rounded-2xl w-full max-w-lg p-6 md:p-8 border border-[#e4e3df] dark:border-[#2e2e2e] shadow-2xl relative overflow-hidden">
        {/* Processing Animated Overlay */}
        {isProcessing && (
          <div className="absolute inset-0 z-30 bg-white/95 dark:bg-[#1c1c1c]/95 backdrop-blur-xs flex flex-col items-center justify-center p-8 text-center animate-fade-in">
            <div className="size-13 rounded-2xl bg-[#e8efeb] dark:bg-[#1f362a] text-[#2b5747] dark:text-[#34d399] flex items-center justify-center mb-4 shadow-sm">
              <Loader2 className="size-6 animate-spin" />
            </div>
            <h4 className="text-base font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] font-reading">
              Synthesizing Study Workspace
            </h4>
            <p className="mt-2 text-xs text-[#5f5f5b] dark:text-[#a3a3a3] max-w-xs leading-relaxed">
              Indexing documents, extracting semantic chunks, and generating your study guide...
            </p>
            <div className="mt-4 flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#f5f5f3] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] text-xs font-semibold text-[#2b5747] dark:text-[#34d399]">
              <span className="size-2 rounded-full bg-[#2b5747] dark:bg-[#34d399] animate-ping" />
              <span>Processing {selectedFiles.length} document(s)...</span>
            </div>
          </div>
        )}

        {/* Close Button */}
        {!isProcessing && (
          <button
            type="button"
            onClick={onClose}
            className="absolute right-6 top-6 text-[#888888] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] transition-colors cursor-pointer p-1"
          >
            <X className="size-4" />
          </button>
        )}

        {/* Header */}
        <div>
          <h3 className="text-xl font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] tracking-tight">
            Create Study Session
          </h3>
          <p className="mt-1 text-xs text-[#5f5f5b] dark:text-[#a3a3a3] leading-relaxed">
            Attach one or multiple documents to build a unified learning workspace.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
          {/* Optional Session Title */}
          <div>
            <label className="text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] block mb-1">
              Session Title (Optional)
            </label>
            <input
              type="text"
              value={sessionTitle}
              disabled={isProcessing}
              onChange={(e) => setSessionTitle(e.target.value)}
              placeholder="e.g. Chapter 4 Cellular Respiration & Citric Cycle"
              className="w-full h-9 px-3 bg-[#fafafa] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-lg text-xs text-[#1a1a1a] dark:text-[#f5f5f5] focus:outline-none focus:border-[#2b5747] disabled:opacity-50"
            />
          </div>

          {/* Folder Selector (clean text, no emojis) */}
          <div>
            <label className="text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] block mb-1">
              Organize into Folder
            </label>
            <select
              value={selectedFolderId}
              disabled={isProcessing}
              onChange={(e) => setSelectedFolderId(e.target.value)}
              className="w-full h-9 px-2.5 bg-[#fafafa] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-lg text-xs font-medium text-[#1a1a1a] dark:text-[#f5f5f5] focus:outline-none focus:border-[#2b5747] cursor-pointer disabled:opacity-50"
            >
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} {f.is_default ? '(Default)' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Dropzone Container */}
          <div className="flex flex-col gap-3">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              disabled={isProcessing}
              accept=".pdf,.docx,.pptx,.txt,.md"
              onChange={handleChange}
              className="hidden"
            />

            <div
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              onClick={() => {
                if (!isProcessing) fileInputRef.current?.click();
              }}
              className={`border-2 border-dashed rounded-xl p-6 bg-[#fafafa] dark:bg-[#121212] flex flex-col items-center justify-center text-center transition-colors ${
                isProcessing ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
              } ${
                dragActive 
                  ? 'border-[#2b5747] dark:border-[#34d399] bg-[#e8efeb] dark:bg-[#1f362a]' 
                  : 'border-[#e4e3df] dark:border-[#2e2e2e] hover:bg-[#f5f5f3] dark:hover:bg-[#252525]'
              }`}
            >
              <UploadIcon className="size-5 text-[#888888] dark:text-[#a3a3a3] mb-2" strokeWidth={1.8} />
              <p className="text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">
                Drop documents here, or <span className="text-[#2b5747] dark:text-[#34d399] hover:underline">browse</span>
              </p>
              <p className="text-[11px] text-[#888888] dark:text-[#737373] mt-1">
                PDF, DOCX, PPTX, TXT, or MD · Multi-document sessions supported
              </p>
            </div>

            {/* Selected Files List with Truncation */}
            {selectedFiles.length > 0 && (
              <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto pr-1">
                <span className="text-xs font-semibold text-[#5f5f5b] dark:text-[#a3a3a3]">
                  Attached Files ({selectedFiles.length}):
                </span>
                {selectedFiles.map((file, idx) => (
                  <div 
                    key={`${file.name}-${idx}`} 
                    className="p-2 bg-[#f5f5f3] dark:bg-[#121212] rounded-lg border border-[#e4e3df] dark:border-[#2e2e2e] text-xs font-medium text-[#1a1a1a] dark:text-[#f5f5f5] flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1 pr-2">
                      <FileText className="size-3.5 text-[#2b5747] dark:text-[#34d399] shrink-0" />
                      <span className="truncate" title={file.name}>
                        {truncateMiddle(file.name, 28)}
                      </span>
                      <span className="text-[10px] text-[#888888] shrink-0">
                        ({(file.size / 1024).toFixed(0)} KB)
                      </span>
                    </div>

                    {!isProcessing && (
                      <button
                        type="button"
                        onClick={(e) => handleRemoveFile(idx, e)}
                        className="text-[#888888] hover:text-[#b91c1c] p-1 rounded hover:bg-[#fee2e2] dark:hover:bg-red-950/30 transition-colors cursor-pointer shrink-0"
                        title="Remove file"
                      >
                        <X className="size-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="mt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isProcessing}
              className="px-3.5 py-1.5 text-xs font-medium text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] transition-colors cursor-pointer disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={selectedFiles.length === 0 || isProcessing}
              className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer shadow-2xs inline-flex items-center gap-1.5 ${
                selectedFiles.length > 0 && !isProcessing
                  ? 'bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-white'
                  : 'bg-[#e4e3df] dark:bg-[#252525] text-[#888888] cursor-not-allowed'
              }`}
            >
              <Sparkles className="size-3.5" />
              <span>{isProcessing ? 'Processing...' : 'Index & Start Session'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
