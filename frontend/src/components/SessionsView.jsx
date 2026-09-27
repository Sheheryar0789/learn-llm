import React, { useState, useMemo } from 'react';
import { 
  FolderTree, 
  Folder, 
  FolderPlus, 
  Plus, 
  Search, 
  Trash2, 
  Edit3, 
  ArrowRight, 
  FolderInput, 
  AlertCircle, 
  FileText, 
  Clock, 
  ExternalLink,
  ChevronRight,
  X,
  Check
} from 'lucide-react';
import { truncateMiddle, formatDate } from '../utils/formatters';

export default function SessionsView({
  folders = [],
  sessions = [],
  user,
  onNewSession,
  onSelectSession,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onRenameSession,
  onMoveSession,
  onDeleteSession
}) {
  // Folder filtering: 'all' or folder_id
  const [selectedFolderId, setSelectedFolderId] = useState('all');
  const [folderSortBy, setFolderSortBy] = useState('name_asc'); // 'name_asc' | 'name_desc' | 'count' | 'newest'
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'oldest' | 'title'

  // Sorted Folders
  const sortedFolders = useMemo(() => {
    const list = [...folders];
    return list.sort((a, b) => {
      // Keep Default folder at top
      if (a.is_default) return -1;
      if (b.is_default) return 1;
      if (folderSortBy === 'name_asc') {
        return (a.name || '').localeCompare(b.name || '');
      }
      if (folderSortBy === 'name_desc') {
        return (b.name || '').localeCompare(a.name || '');
      }
      if (folderSortBy === 'count') {
        const countA = sessions.filter((s) => s.folder_id === a.id).length;
        const countB = sessions.filter((s) => s.folder_id === b.id).length;
        return countB - countA;
      }
      if (folderSortBy === 'newest') {
        return new Date(b.created_at || 0) - new Date(a.created_at || 0);
      }
      return 0;
    });
  }, [folders, folderSortBy, sessions]);

  // Modals state
  const [isNewFolderOpen, setIsNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const [renameFolderTarget, setRenameFolderTarget] = useState(null);
  const [renameFolderName, setRenameFolderName] = useState('');

  const [deleteFolderTarget, setDeleteFolderTarget] = useState(null);
  const [isDeletingFolder, setIsDeletingFolder] = useState(false);

  const [moveSessionTarget, setMoveSessionTarget] = useState(null);
  const [targetFolderForMove, setTargetFolderForMove] = useState('');

  const [renameSessionTarget, setRenameSessionTarget] = useState(null);
  const [renameSessionTitle, setRenameSessionTitle] = useState('');

  const [deleteSessionTarget, setDeleteSessionTarget] = useState(null);
  const [isDeletingSession, setIsDeletingSession] = useState(false);

  // Filtered & Sorted Sessions
  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      // Folder filter
      if (selectedFolderId !== 'all' && s.folder_id !== selectedFolderId) {
        return false;
      }
      // Search filter (matches title, document names, or date)
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const titleMatch = s.title?.toLowerCase().includes(query);
        const docMatch = s.source_names?.some((doc) => doc.toLowerCase().includes(query));
        const dateMatch = s.created_at?.toLowerCase().includes(query) || formatDate(s.created_at).toLowerCase().includes(query);
        return titleMatch || docMatch || dateMatch;
      }
      return true;
    }).sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0);
      }
      if (sortBy === 'oldest') {
        return new Date(a.created_at || 0) - new Date(b.created_at || 0);
      }
      if (sortBy === 'title') {
        return (a.title || '').localeCompare(b.title || '');
      }
      return 0;
    });
  }, [sessions, selectedFolderId, searchQuery, sortBy]);

  // Handlers for Folder Actions
  const handleCreateFolder = async (e) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    if (onCreateFolder) {
      await onCreateFolder(newFolderName.trim());
    }
    setNewFolderName('');
    setIsNewFolderOpen(false);
  };

  const handleRenameFolder = async (e) => {
    e.preventDefault();
    if (!renameFolderTarget || !renameFolderName.trim()) return;
    if (onRenameFolder) {
      await onRenameFolder(renameFolderTarget.id, renameFolderName.trim());
    }
    setRenameFolderTarget(null);
    setRenameFolderName('');
  };

  const handleConfirmDeleteFolder = async () => {
    if (!deleteFolderTarget) return;
    setIsDeletingFolder(true);
    try {
      if (onDeleteFolder) {
        await onDeleteFolder(deleteFolderTarget.id);
      }
      if (selectedFolderId === deleteFolderTarget.id) {
        setSelectedFolderId('all');
      }
    } finally {
      setIsDeletingFolder(false);
      setDeleteFolderTarget(null);
    }
  };

  // Handlers for Session Actions
  const handleMoveSession = async (e) => {
    e.preventDefault();
    if (!moveSessionTarget || !targetFolderForMove) return;
    if (onMoveSession) {
      await onMoveSession(moveSessionTarget.id, targetFolderForMove);
    }
    setMoveSessionTarget(null);
  };

  const handleRenameSession = async (e) => {
    e.preventDefault();
    if (!renameSessionTarget || !renameSessionTitle.trim()) return;
    if (onRenameSession) {
      await onRenameSession(renameSessionTarget.id, renameSessionTitle.trim());
    }
    setRenameSessionTarget(null);
  };

  const handleConfirmDeleteSession = async () => {
    if (!deleteSessionTarget) return;
    setIsDeletingSession(true);
    try {
      if (onDeleteSession) {
        await onDeleteSession(deleteSessionTarget.id);
      }
    } finally {
      setIsDeletingSession(false);
      setDeleteSessionTarget(null);
    }
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-10 md:px-12 md:py-14 flex-1 bg-[#fafafa] dark:bg-[#121212] font-sans-ui transition-colors">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between pb-8 border-b border-[#e4e3df] dark:border-[#2e2e2e]">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#1a1a1a] dark:text-[#f5f5f5] font-reading">
            Study Sessions & Folders
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#5f5f5b] dark:text-[#a3a3a3]">
            Organize multi-document workspaces by subject and topic.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsNewFolderOpen(true)}
            className="h-9 px-3.5 rounded-lg border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] hover:bg-[#f5f5f3] dark:hover:bg-[#252525] text-[#1a1a1a] dark:text-[#f5f5f5] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
          >
            <FolderPlus className="size-4 text-[#2b5747] dark:text-[#34d399]" />
            <span>New Folder</span>
          </button>

          <button
            type="button"
            onClick={onNewSession}
            className="h-9 px-4 rounded-lg bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
          >
            <Plus className="size-4" strokeWidth={2} />
            <span>Upload Material</span>
          </button>
        </div>
      </header>

      {/* Main Layout: Left Folder Tree, Right Sessions Grid */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-8 items-start">
        {/* Left: Folders Sidebar */}
        <aside className="p-4 rounded-xl border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] shadow-2xs">
          <div className="flex items-center justify-between pb-3 border-b border-[#e4e3df] dark:border-[#2e2e2e]">
            <span className="text-xs font-semibold text-[#888888] dark:text-[#a3a3a3] uppercase tracking-wider">
              Folders ({folders.length})
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-[#888888] dark:text-[#737373]">Sort:</span>
              <select
                value={folderSortBy}
                onChange={(e) => setFolderSortBy(e.target.value)}
                className="h-6 px-1.5 bg-[#fafafa] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] rounded text-[10px] font-medium text-[#1a1a1a] dark:text-[#f5f5f5] focus:outline-none focus:border-[#2b5747] cursor-pointer"
                title="Sort folders"
              >
                <option value="name_asc">A-Z</option>
                <option value="name_desc">Z-A</option>
                <option value="count">Count</option>
                <option value="newest">Newest</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-1 mt-3">
            {/* All Folders Option */}
            <button
              type="button"
              onClick={() => setSelectedFolderId('all')}
              className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer text-left ${
                selectedFolderId === 'all'
                  ? 'bg-[#e8efeb] dark:bg-[#1f362a] text-[#2b5747] dark:text-[#34d399] font-semibold'
                  : 'text-[#5f5f5b] dark:text-[#a3a3a3] hover:bg-[#f5f5f3] dark:hover:bg-[#252525] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5]'
              }`}
            >
              <div className="flex items-center gap-2">
                <FolderTree className="size-3.5" />
                <span>All Sessions</span>
              </div>
              <span className="text-[11px] font-mono text-[#888888] dark:text-[#737373]">
                {sessions.length}
              </span>
            </button>

            {/* Folder List */}
            {sortedFolders.map((folder) => {
              const isSelected = selectedFolderId === folder.id;
              const count = sessions.filter((s) => s.folder_id === folder.id).length;

              return (
                <div
                  key={folder.id}
                  className={`group flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#e8efeb] dark:bg-[#1f362a] text-[#2b5747] dark:text-[#34d399] font-semibold'
                      : 'text-[#5f5f5b] dark:text-[#a3a3a3] hover:bg-[#f5f5f3] dark:hover:bg-[#252525] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5]'
                  }`}
                  onClick={() => setSelectedFolderId(folder.id)}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1 pr-2">
                    <Folder className="size-3.5 shrink-0" />
                    <span className="truncate" title={folder.name}>
                      {truncateMiddle(folder.name, 18)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-[11px] font-mono text-[#888888] dark:text-[#737373] group-hover:hidden">
                      {count}
                    </span>

                    {/* Action buttons (only for non-default folders) */}
                    {!folder.is_default && (
                      <div className="hidden group-hover:flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRenameFolderTarget(folder);
                            setRenameFolderName(folder.name);
                          }}
                          className="p-1 hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] rounded hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                          title="Rename folder"
                        >
                          <Edit3 className="size-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteFolderTarget(folder);
                          }}
                          className="p-1 hover:text-[#b91c1c] rounded hover:bg-[#fee2e2] dark:hover:bg-red-950/30 cursor-pointer"
                          title="Delete folder"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Right: Sessions List & Search */}
        <div className="flex flex-col gap-5 min-w-0">
          {/* Search, Filter, Sort Toolbar */}
          <div className="p-3.5 rounded-xl border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative w-full sm:w-72">
              <Search className="size-4 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by title, document, or date..."
                className="w-full h-9 pl-9 pr-3 text-xs bg-[#fafafa] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-lg text-[#1a1a1a] dark:text-[#f5f5f5] placeholder:text-[#888888] dark:placeholder:text-[#737373] focus:outline-none focus:border-[#2b5747] dark:focus:border-[#34d399]"
              />
            </div>

            {/* Sort Control */}
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <span className="text-xs text-[#888888] dark:text-[#a3a3a3]">Sort:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="h-8 px-2.5 bg-[#fafafa] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-lg text-xs font-medium text-[#1a1a1a] dark:text-[#f5f5f5] focus:outline-none focus:border-[#2b5747] cursor-pointer"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="title">Title (A-Z)</option>
              </select>
            </div>
          </div>

          {/* Sessions Grid */}
          {filteredSessions.length > 0 ? (
            <div className="flex flex-col gap-3">
              {filteredSessions.map((session) => {
                const docCount = session.source_names?.length || 1;
                const title = session.title || session.source_names?.[0] || 'Study Session';
                const truncatedTitle = truncateMiddle(title, 34);

                return (
                  <div
                    key={session.id}
                    className="p-5 rounded-xl border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] shadow-2xs hover:border-[#2b5747]/40 dark:hover:border-[#34d399]/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 group"
                  >
                    <div 
                      onClick={() => onSelectSession(session)}
                      className="min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] group-hover:text-[#2b5747] dark:group-hover:text-[#34d399] transition-colors truncate font-reading" title={title}>
                          {truncatedTitle}
                        </h3>

                        <span className="text-[11px] font-medium text-[#5f5f5b] dark:text-[#a3a3a3] px-2 py-0.5 rounded-full bg-[#f5f5f3] dark:bg-[#252525] shrink-0 inline-flex items-center gap-1">
                          <Folder className="size-3 text-[#2b5747] dark:text-[#34d399]" />
                          <span>{session.folder_name || 'Default'}</span>
                        </span>
                      </div>

                      <div className="mt-2 flex items-center gap-4 text-[11px] text-[#888888] dark:text-[#737373]">
                        {session.created_at && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3" />
                            <span>Created {formatDate(session.created_at)}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Actions Menu */}
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => {
                          setMoveSessionTarget(session);
                          setTargetFolderForMove(session.folder_id || 'default');
                        }}
                        className="p-1.5 text-[#888888] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] hover:bg-[#f1f1ef] dark:hover:bg-[#252525] rounded-md transition-colors cursor-pointer"
                        title="Move to another folder"
                      >
                        <FolderInput className="size-4" strokeWidth={1.8} />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRenameSessionTarget(session);
                          setRenameSessionTitle(session.title || '');
                        }}
                        className="p-1.5 text-[#888888] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] hover:bg-[#f1f1ef] dark:hover:bg-[#252525] rounded-md transition-colors cursor-pointer"
                        title="Rename session"
                      >
                        <Edit3 className="size-4" strokeWidth={1.8} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteSessionTarget(session)}
                        className="p-1.5 text-[#888888] hover:text-[#b91c1c] hover:bg-[#fee2e2] dark:hover:bg-red-950/30 rounded-md transition-colors cursor-pointer"
                        title="Delete session"
                      >
                        <Trash2 className="size-4" strokeWidth={1.8} />
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectSession(session)}
                        className="h-8 px-3 rounded-lg bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs ml-1"
                      >
                        <span>Open</span>
                        <ChevronRight className="size-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-12 rounded-xl border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] text-center flex flex-col items-center justify-center">
              <FolderTree className="size-8 text-[#888888] dark:text-[#737373] mb-3" strokeWidth={1.5} />
              <h3 className="text-sm font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">
                No study sessions found
              </h3>
              <p className="mt-1 text-xs text-[#5f5f5b] dark:text-[#a3a3a3] max-w-sm">
                {searchQuery ? `No sessions match "${searchQuery}".` : 'No sessions inside this folder yet.'}
              </p>
              <button
                type="button"
                onClick={onNewSession}
                className="mt-4 h-8 px-3.5 rounded-lg bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-white text-xs font-semibold cursor-pointer transition-colors shadow-2xs inline-flex items-center gap-1.5"
              >
                <Plus className="size-3.5" />
                <span>Upload Material</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* MODAL: New Folder */}
      {isNewFolderOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in font-sans-ui">
          <div className="bg-white dark:bg-[#1c1c1c] rounded-2xl p-6 max-w-md w-full border border-[#e4e3df] dark:border-[#2e2e2e] shadow-2xl">
            <h3 className="text-base font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] mb-1">Create New Folder</h3>
            <p className="text-xs text-[#5f5f5b] dark:text-[#a3a3a3] mb-4">
              Group related study materials and multi-document sessions.
            </p>
            <form onSubmit={handleCreateFolder}>
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="e.g. Organic Chemistry, CS 101, Midterms..."
                className="w-full h-10 px-3 bg-[#fafafa] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-lg text-sm text-[#1a1a1a] dark:text-[#f5f5f5] focus:outline-none focus:border-[#2b5747] mb-4"
                autoFocus
                required
              />
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsNewFolderOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-medium text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-white rounded-lg transition-colors cursor-pointer shadow-2xs"
                >
                  Create Folder
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Rename Folder */}
      {renameFolderTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in font-sans-ui">
          <div className="bg-white dark:bg-[#1c1c1c] rounded-2xl p-6 max-w-md w-full border border-[#e4e3df] dark:border-[#2e2e2e] shadow-2xl">
            <h3 className="text-base font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] mb-1">Rename Folder</h3>
            <p className="text-xs text-[#5f5f5b] dark:text-[#a3a3a3] mb-4">
              Enter a new name for folder <span className="font-semibold">{renameFolderTarget.name}</span>.
            </p>
            <form onSubmit={handleRenameFolder}>
              <input
                type="text"
                value={renameFolderName}
                onChange={(e) => setRenameFolderName(e.target.value)}
                className="w-full h-10 px-3 bg-[#fafafa] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-lg text-sm text-[#1a1a1a] dark:text-[#f5f5f5] focus:outline-none focus:border-[#2b5747] mb-4"
                autoFocus
                required
              />
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setRenameFolderTarget(null)}
                  className="px-3.5 py-1.5 text-xs font-medium text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-white rounded-lg transition-colors cursor-pointer shadow-2xs"
                >
                  Save Name
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Delete Folder Cascade Confirmation */}
      {deleteFolderTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in font-sans-ui">
          <div className="bg-white dark:bg-[#1c1c1c] rounded-2xl p-6 max-w-md w-full border border-[#e4e3df] dark:border-[#2e2e2e] shadow-2xl">
            <div className="flex items-center gap-3 text-[#b91c1c] dark:text-[#ef4444] mb-3">
              <AlertCircle className="size-5 shrink-0" />
              <h3 className="text-base font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">Delete Folder?</h3>
            </div>
            <p className="text-xs text-[#5f5f5b] dark:text-[#a3a3a3] leading-relaxed mb-6">
              Deleting <span className="font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">"{deleteFolderTarget.name}"</span> will <strong>cascade-delete all sessions</strong> contained inside it, including their summaries, quizzes, and chat history. This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteFolderTarget(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingFolder}
                onClick={handleConfirmDeleteFolder}
                className="px-4 py-1.5 text-xs font-semibold bg-[#b91c1c] hover:bg-[#991b1b] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50 shadow-2xs"
              >
                {isDeletingFolder ? 'Deleting...' : 'Delete Folder & Sessions'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Move Session to Folder */}
      {moveSessionTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in font-sans-ui">
          <div className="bg-white dark:bg-[#1c1c1c] rounded-2xl p-6 max-w-md w-full border border-[#e4e3df] dark:border-[#2e2e2e] shadow-2xl">
            <h3 className="text-base font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] mb-1">Move Session</h3>
            <p className="text-xs text-[#5f5f5b] dark:text-[#a3a3a3] mb-4">
              Select destination folder for <span className="font-semibold">{moveSessionTarget.title}</span>.
            </p>
            <form onSubmit={handleMoveSession}>
              <select
                value={targetFolderForMove}
                onChange={(e) => setTargetFolderForMove(e.target.value)}
                className="w-full h-10 px-3 bg-[#fafafa] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-lg text-sm text-[#1a1a1a] dark:text-[#f5f5f5] focus:outline-none focus:border-[#2b5747] mb-4 cursor-pointer"
              >
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} {f.is_default ? '(Default)' : ''}
                  </option>
                ))}
              </select>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setMoveSessionTarget(null)}
                  className="px-3.5 py-1.5 text-xs font-medium text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-white rounded-lg transition-colors cursor-pointer shadow-2xs"
                >
                  Move Session
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Rename Session */}
      {renameSessionTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in font-sans-ui">
          <div className="bg-white dark:bg-[#1c1c1c] rounded-2xl p-6 max-w-md w-full border border-[#e4e3df] dark:border-[#2e2e2e] shadow-2xl">
            <h3 className="text-base font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] mb-1">Rename Session</h3>
            <p className="text-xs text-[#5f5f5b] dark:text-[#a3a3a3] mb-4">
              Enter a custom title for this study session.
            </p>
            <form onSubmit={handleRenameSession}>
              <input
                type="text"
                value={renameSessionTitle}
                onChange={(e) => setRenameSessionTitle(e.target.value)}
                className="w-full h-10 px-3 bg-[#fafafa] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-lg text-sm text-[#1a1a1a] dark:text-[#f5f5f5] focus:outline-none focus:border-[#2b5747] mb-4"
                autoFocus
                required
              />
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setRenameSessionTarget(null)}
                  className="px-3.5 py-1.5 text-xs font-medium text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-white rounded-lg transition-colors cursor-pointer shadow-2xs"
                >
                  Save Title
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Delete Session Confirmation */}
      {deleteSessionTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in font-sans-ui">
          <div className="bg-white dark:bg-[#1c1c1c] rounded-2xl p-6 max-w-md w-full border border-[#e4e3df] dark:border-[#2e2e2e] shadow-2xl">
            <div className="flex items-center gap-3 text-[#b91c1c] dark:text-[#ef4444] mb-3">
              <AlertCircle className="size-5 shrink-0" />
              <h3 className="text-base font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">Delete Study Session?</h3>
            </div>
            <p className="text-xs text-[#5f5f5b] dark:text-[#a3a3a3] leading-relaxed mb-6">
              Are you sure you want to delete <span className="font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">"{deleteSessionTarget.title}"</span>? This will permanently delete the session workspace.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteSessionTarget(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingSession}
                onClick={handleConfirmDeleteSession}
                className="px-4 py-1.5 text-xs font-semibold bg-[#b91c1c] hover:bg-[#991b1b] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50 shadow-2xs"
              >
                {isDeletingSession ? 'Deleting...' : 'Delete Session'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
