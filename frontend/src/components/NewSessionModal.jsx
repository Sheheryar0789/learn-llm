import React, { useState, useRef } from 'react';
import { X, Upload as UploadIcon, FileText } from 'lucide-react';

export default function NewSessionModal({ isOpen, onClose, onUpload, isProcessing }) {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const fileInputRef = useRef(null);

  if (!isOpen) return null;

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const newFiles = Array.from(e.dataTransfer.files);
      setSelectedFiles(prev => [...prev, ...newFiles]);
    }
  };

  const handleChange = (e) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      const newFiles = Array.from(e.target.files);
      setSelectedFiles(prev => [...prev, ...newFiles]);
    }
  };

  const handleRemoveFile = (indexToRemove, e) => {
    e.stopPropagation();
    setSelectedFiles(prev => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (selectedFiles.length > 0) {
      onUpload(selectedFiles);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-white rounded-2xl w-full max-w-lg p-8 border border-[#e4e3df] shadow-2xl relative">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute right-6 top-6 text-[#888888] hover:text-[#1a1a1a] transition-colors cursor-pointer p-1"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div>
          <h3 className="text-xl font-semibold text-[#1a1a1a] tracking-tight">
            Upload material
          </h3>
          <p className="mt-1.5 text-sm text-[#5f5f5b] leading-relaxed">
            Lecture notes, textbook chapters, or readings. Sensei will summarize it for you.
          </p>
        </div>

        {/* Dropzone Container */}
        <div className="mt-6 flex flex-col gap-4">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.pptx,.txt,.md"
            onChange={handleChange}
            className="hidden"
          />

          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-8 bg-[#fafafa] flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
              dragActive 
                ? 'border-[#2e5e4e] bg-[#e8efeb]' 
                : 'border-[#e4e3df] hover:bg-[#f5f5f3]'
            }`}
          >
            <UploadIcon className="w-6 h-6 text-[#888888] mb-3" strokeWidth={1.7} />
            <p className="text-sm font-medium text-[#1a1a1a]">
              Drop a file here, or <span className="text-[#2e5e4e] font-semibold hover:underline">browse</span>
            </p>
            <p className="text-xs text-[#888888] mt-1.5">
              PDF, DOCX, PPTX, TXT, or Markdown · up to 50 MB
            </p>
          </div>

          {/* Selected Files List with Delete Buttons */}
          {selectedFiles.length > 0 && (
            <div className="flex flex-col gap-2 max-h-40 overflow-y-auto pr-1">
              <span className="text-xs font-semibold text-[#5f5f5b]">Selected Files ({selectedFiles.length}):</span>
              {selectedFiles.map((file, idx) => (
                <div key={`${file.name}-${idx}`} className="p-2.5 bg-[#f8f9fa] rounded-lg border border-[#e4e3df] text-xs font-medium text-[#1a1a1a] flex items-center justify-between group">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-[#2b5747] shrink-0" />
                    <span className="truncate">{file.name}</span>
                    <span className="text-[10px] text-[#888888] shrink-0">({(file.size / 1024).toFixed(0)} KB)</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleRemoveFile(idx, e)}
                    className="text-[#888888] hover:text-[#b91c1c] p-1 rounded hover:bg-[#fee2e2] transition-colors cursor-pointer"
                    title="Remove file"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="mt-8 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#5f5f5b] hover:text-[#1a1a1a] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={selectedFiles.length === 0 || isProcessing}
            className={`px-5 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
              selectedFiles.length > 0 && !isProcessing
                ? 'bg-[#2b5747] hover:bg-[#234538] text-white shadow-2xs'
                : 'bg-[#e4e3df] text-[#888888] cursor-not-allowed'
            }`}
          >
            {isProcessing ? 'Uploading...' : 'Upload'}
          </button>
        </div>
      </div>
    </div>
  );
}
