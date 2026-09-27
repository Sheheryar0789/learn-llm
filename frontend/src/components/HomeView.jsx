import React, { useState } from 'react';
import { Plus, FileText, Upload, Trash2, Layers, HelpCircle, ExternalLink, AlertCircle, Edit3, Check } from 'lucide-react';

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function getFileExtension(fileName) {
  if (!fileName || !fileName.includes('.')) return 'DOC';
  return fileName.split('.').pop().toUpperCase();
}

export default function HomeView({ 
  documents = [], 
  user, 
  onNewSession, 
  onSelectSession, 
  onDeleteSession, 
  onRenameSession, 
  onTabChange,
  customTitles = {}
}) {
  const userName = user?.full_name?.split(' ')[0] || (user?.email ? user.email.split('@')[0] : 'Student');
  
  // Modals state
  const [deleteConfirmDoc, setDeleteConfirmDoc] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [renameDoc, setRenameDoc] = useState(null);
  const [newTitleInput, setNewTitleInput] = useState('');

  const confirmDelete = async (docName) => {
    setIsDeleting(true);
    try {
      if (onDeleteSession) {
        await onDeleteSession(docName);
      }
    } catch (e) {
      console.error("Error deleting session:", e);
    } finally {
      setIsDeleting(false);
      setDeleteConfirmDoc(null);
    }
  };

  const handleOpenRename = (sourceName, currentTitle, e) => {
    e.stopPropagation();
    setRenameDoc(sourceName);
    setNewTitleInput(currentTitle);
  };

  const handleSaveRename = (e) => {
    e.preventDefault();
    if (!renameDoc || !newTitleInput.trim()) return;
    if (onRenameSession) {
      onRenameSession(renameDoc, newTitleInput.trim());
    }
    setRenameDoc(null);
  };

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-12 md:px-12 md:py-16 flex-1 bg-[#fafafa]">
      {/* Header */}
      <header className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#1a1a1a] font-reading">
            {getGreeting()}, {userName}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-[#5f5f5b] font-sans-ui">
            Review your documents, study flashcards, or take a practice quiz.
          </p>
        </div>
        <div>
          <button
            onClick={onNewSession}
            className="h-9 px-4 bg-[#2b5747] hover:bg-[#234538] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-2xs rounded-lg font-sans-ui"
          >
            <Plus className="size-4" strokeWidth={2} />
            <span>Upload material</span>
          </button>
        </div>
      </header>

      {/* Monotone Loaded Documents Section */}
      <section aria-labelledby="documents-heading" className="mt-10 font-sans-ui">
        <div className="flex items-center justify-between mb-3">
          <h2 id="documents-heading" className="text-xs font-semibold text-[#5f5f5b] uppercase tracking-wider">
            Your Documents & Sessions ({documents.length})
          </h2>
          {documents.length > 0 && (
            <button
              onClick={onNewSession}
              className="text-xs font-semibold text-[#2b5747] hover:underline cursor-pointer"
            >
              + Add more
            </button>
          )}
        </div>

        <div className="border-t border-[#e4e3df]">
          {documents && documents.length > 0 ? (
            documents.map((docItem, idx) => {
              const sourceName = typeof docItem === 'string' ? docItem : (docItem.source_name || docItem.title);
              const defaultTitle = typeof docItem === 'string' ? docItem.replace(/\.[^/.]+$/, '') : (docItem.title || 'Document');
              const title = customTitles[sourceName] || defaultTitle;
              const isSummarizing = typeof docItem === 'object' && (docItem.status === '• Summarizing...' || docItem.isSummarizing);
              const ext = getFileExtension(sourceName);

              return (
                <div
                  key={idx}
                  onClick={() => onSelectSession([sourceName])}
                  className="group border-b border-[#e4e3df] py-4 flex items-center justify-between cursor-pointer hover:bg-[#f5f5f3] -mx-3 px-3 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    {/* Monotone File Badge */}
                    <div className="size-8 rounded-lg border border-[#e4e3df] bg-[#f5f5f3] flex items-center justify-center text-[#1a1a1a] shrink-0 text-[10px] font-mono font-semibold">
                      {ext}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-[#1a1a1a] group-hover:text-[#2e5e4e] transition-colors font-reading">
                          {title}
                        </p>
                        {isSummarizing && (
                          <span className="text-[10px] font-medium text-[#5f5f5b] bg-[#f5f5f3] border border-[#e4e3df] px-2 py-0.5 rounded-full inline-flex items-center gap-1 shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#2b5747] animate-ping" />
                            Summarizing
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#888888] truncate">
                        {sourceName} · Ready for study
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => handleOpenRename(sourceName, title, e)}
                      className="p-1.5 text-[#888888] hover:text-[#1a1a1a] hover:bg-[#ebebea] rounded-md transition-colors cursor-pointer"
                      title="Rename session"
                    >
                      <Edit3 className="size-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectSession([sourceName]);
                      }}
                      className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-[#2b5747] hover:bg-[#e8efeb] px-2.5 py-1.5 rounded-md transition-colors"
                    >
                      <span>Study</span>
                      <ExternalLink className="size-3" />
                    </button>

                    {onDeleteSession && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteConfirmDoc(sourceName);
                        }}
                        className="p-1.5 text-[#888888] hover:text-[#b91c1c] hover:bg-[#fee2e2] rounded-md transition-colors cursor-pointer"
                        title="Delete session"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            /* Monotone Friendly Empty State */
            <div className="py-12 px-6 border-b border-[#e4e3df] bg-white rounded-xl my-3 border flex flex-col items-center justify-center text-center">
              <FileText className="size-6 text-[#888888] mb-2.5" strokeWidth={1.5} />
              <h3 className="text-sm font-semibold text-[#1a1a1a]">
                No study materials uploaded yet
              </h3>
              <p className="mt-1 text-xs text-[#5f5f5b] max-w-sm leading-relaxed">
                Upload your course readings, PDF chapters, Word documents, PowerPoint slides, or notes.
              </p>
              <button
                onClick={onNewSession}
                className="mt-4 h-8 rounded-lg px-3.5 bg-[#2b5747] hover:bg-[#234538] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
              >
                <Upload className="size-3" strokeWidth={2} />
                <span>Upload document</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Monotone Flashcards Section */}
      <section className="mt-10 font-sans-ui">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-semibold text-[#5f5f5b] uppercase tracking-wider">
            Flashcard Decks
          </h2>
          {documents.length > 0 && onTabChange && (
            <button
              onClick={() => onTabChange('flashcards')}
              className="text-xs font-semibold text-[#2b5747] hover:underline cursor-pointer"
            >
              Open flashcards →
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {documents.length > 0 ? (
            documents.slice(0, 4).map((docItem, idx) => {
              const sourceName = typeof docItem === 'string' ? docItem : (docItem.source_name || docItem.title);
              const defaultTitle = typeof docItem === 'string' ? docItem.replace(/\.[^/.]+$/, '') : (docItem.title || 'Document');
              const title = customTitles[sourceName] || defaultTitle;

              return (
                <div
                  key={idx}
                  onClick={() => {
                    if (onSelectSession) onSelectSession([sourceName]);
                    if (onTabChange) onTabChange('flashcards');
                  }}
                  className="bg-white rounded-xl border border-[#e4e3df] p-4 flex items-center justify-between hover:border-[#2b5747]/40 cursor-pointer transition-colors shadow-2xs"
                >
                  <div className="min-w-0 flex-1 pr-3">
                    <h4 className="text-xs font-semibold text-[#1a1a1a] truncate font-reading">
                      {title}
                    </h4>
                    <p className="text-[11px] text-[#888888] mt-0.5 truncate">
                      Flashcards Deck
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#2b5747] shrink-0">
                    Review →
                  </span>
                </div>
              );
            })
          ) : (
            <div className="col-span-2 p-5 bg-white rounded-xl border border-[#e4e3df] text-center">
              <p className="text-xs text-[#5f5f5b]">Upload a document to generate and review flashcards.</p>
            </div>
          )}
        </div>
      </section>

      {/* Monotone Clean Quiz Box (No flashy tags, no multiple lines) */}
      <section className="mt-10 font-sans-ui">
        <h2 className="text-xs font-semibold text-[#5f5f5b] uppercase tracking-wider mb-3">
          Quiz Maker
        </h2>

        <div className="bg-white rounded-xl border border-[#e4e3df] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
          <div>
            <h3 className="text-sm font-semibold text-[#1a1a1a]">Practice Quiz</h3>
            <p className="text-xs text-[#5f5f5b] mt-0.5">
              Test your comprehension with 5-question multiple choice quizzes based on your material.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onTabChange && onTabChange('quiz')}
            className="h-9 px-4 rounded-lg bg-[#2b5747] hover:bg-[#234538] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs shrink-0"
          >
            <HelpCircle className="size-3.5" />
            <span>Launch Quiz</span>
          </button>
        </div>
      </section>

      {/* Rename Session Modal */}
      {renameDoc && (
        <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in font-sans-ui">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full border border-[#e4e3df] shadow-2xl">
            <h3 className="text-base font-semibold text-[#1a1a1a] mb-1">Rename Study Session</h3>
            <p className="text-xs text-[#5f5f5b] mb-4">
              Enter a custom title for <span className="font-semibold">{renameDoc}</span>.
            </p>
            <form onSubmit={handleSaveRename}>
              <input
                type="text"
                value={newTitleInput}
                onChange={(e) => setNewTitleInput(e.target.value)}
                placeholder="Session title..."
                className="w-full h-10 px-3 bg-[#fafafa] border border-[#e4e3df] rounded-lg text-sm text-[#1a1a1a] focus:outline-none focus:border-[#2b5747] mb-4"
                autoFocus
                required
              />
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setRenameDoc(null)}
                  className="px-3.5 py-1.5 text-xs font-medium text-[#5f5f5b] hover:text-[#1a1a1a] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-[#2b5747] hover:bg-[#234538] text-white rounded-lg transition-colors cursor-pointer"
                >
                  Save Title
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Proper UI Delete Confirmation Modal */}
      {deleteConfirmDoc && (
        <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in font-sans-ui">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full border border-[#e4e3df] shadow-2xl">
            <div className="flex items-center gap-3 text-[#b91c1c] mb-3">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <h3 className="text-base font-semibold text-[#1a1a1a]">Delete Study Session?</h3>
            </div>
            <p className="text-xs text-[#5f5f5b] leading-relaxed mb-6">
              Are you sure you want to delete <span className="font-semibold text-[#1a1a1a]">"{deleteConfirmDoc}"</span>? This will permanently remove the document, embeddings, summaries, flashcards, and tutor chat history.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteConfirmDoc(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-[#5f5f5b] hover:text-[#1a1a1a] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => confirmDelete(deleteConfirmDoc)}
                className="px-4 py-1.5 text-xs font-semibold bg-[#b91c1c] hover:bg-[#991b1b] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
