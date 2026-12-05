import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileUp,
  FolderSync,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import type { LayoutDocument, LayoutStore } from '../../types/lcars';
import {
  LAYOUT_FILE_EXTENSION,
  downloadLayoutFile,
  layoutFileName,
  parseLayoutFileText,
  sanitizeLayoutName,
} from '../../utils/layoutStore';
import { LayoutImportError } from '../../utils/layoutSchema';
import type { LcarsTone } from '../../utils/sound';

interface LayoutsModalProps {
  store: LayoutStore;
  onClose: () => void;
  onSwitchLayout: (name: string) => void;
  onCreateLayout: (name: string) => void;
  onRenameLayout: (oldName: string, newName: string) => void;
  onDuplicateLayout: (name: string) => void;
  onDeleteLayout: (name: string) => void;
  /** Load a layout parsed from a `.lcars.json` file, under the given name. */
  onLoadLayoutDocument: (name: string, doc: LayoutDocument) => void;
  onPlayTone: (tone: LcarsTone) => void;
  /** Linked file (§7.3, Phase 5): a `.lcars.json` watched for MCP edits. */
  linkedFile: { name: string } | null;
  fileSyncSupported: boolean;
  linkedFileDirty: boolean;
  linkedFileChanged: boolean;
  onLinkFile: () => void;
  onSaveLinkedFile: () => void;
  onReloadLinkedFile: () => void;
  onUnlinkFile: () => void;
}

/**
 * Named layouts (§4.4): list, rename, duplicate, delete, switch — plus
 * file save/load (`.lcars.json`) so a layout can live in a repo next to
 * the code that renders it. Files keep hidden widgets: they are part of
 * the document, only excluded from preview and HTML/YAML export.
 */
export const LayoutsModal: React.FC<LayoutsModalProps> = ({
  store,
  onClose,
  onSwitchLayout,
  onCreateLayout,
  onRenameLayout,
  onDuplicateLayout,
  onDeleteLayout,
  onLoadLayoutDocument,
  onPlayTone,
  linkedFile,
  fileSyncSupported,
  linkedFileDirty,
  linkedFileChanged,
  onLinkFile,
  onSaveLinkedFile,
  onReloadLinkedFile,
  onUnlinkFile,
}) => {
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const names = Object.keys(store.layouts);

  const run = (fn: () => void) => {
    try {
      fn();
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    }
  };

  const handleCreate = () => {
    const name = sanitizeLayoutName(newName);
    if (!name) {
      setError('Give the new layout a name first.');
      return;
    }
    run(() => {
      onCreateLayout(name);
      setNewName('');
      onPlayTone('confirm');
    });
  };

  const handleFileLoad = async (file: File) => {
    try {
      const text = await file.text();
      const doc = parseLayoutFileText(text);
      const base = file.name.endsWith(LAYOUT_FILE_EXTENSION)
        ? file.name.slice(0, -LAYOUT_FILE_EXTENSION.length)
        : file.name.replace(/\.[^.]+$/, '');
      onLoadLayoutDocument(sanitizeLayoutName(base) || doc.config.title || 'Imported Layout', doc);
      setError(null);
      onPlayTone('confirm');
    } catch (err) {
      if (err instanceof LayoutImportError) {
        setError(
          `Invalid layout file: ${err.issues.slice(0, 3).join('; ')}${
            err.issues.length > 3 ? ` (+${err.issues.length - 3} more)` : ''
          }`,
        );
      } else {
        setError('Could not read that file as a layout.');
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-[#111318] border border-[#262B38] rounded-xl shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#222632] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-neutral-100">Saved Layouts</h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Named layouts live in this browser. Save a file to keep one in a repo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close layouts modal"
            className="p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-[#1E222E]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          {/* New layout */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreate();
              }}
              placeholder="New layout name…"
              aria-label="New layout name"
              className="flex-1 bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
            />
            <button
              type="button"
              onClick={handleCreate}
              className="px-3 py-1.5 text-xs font-semibold text-black bg-[#FF9900] rounded-md hover:brightness-110 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              New Layout
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              title="Load a .lcars.json file from disk"
              className="px-3 py-1.5 text-xs font-medium text-neutral-200 bg-[#1A1E28] border border-[#2A3040] rounded-md hover:bg-[#232836] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5" />
              Load File
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".lcars.json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileLoad(file);
                e.target.value = '';
              }}
            />
          </div>

          {error && (
            <p className="text-xs text-red-400" role="alert">
              {error}
            </p>
          )}

          {/* Linked file (§7.3, Phase 5): the bridge to the MCP server.
              Link a .lcars.json and the Studio watches it for external
              edits; Save writes the current layout back. Chromium-only —
              other browsers keep the download/upload flow above. */}
          <div className="rounded-lg border border-[#232836] bg-[#141720] px-3 py-2.5 space-y-2">
            <div className="flex items-center gap-2">
              <FolderSync className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
              <span className="text-xs font-medium text-neutral-100">
                Linked file (MCP sync)
              </span>
              {linkedFile && (
                <span className="ml-auto text-[11px] text-neutral-400 truncate max-w-[220px]" title={linkedFile.name}>
                  {linkedFile.name}
                  {linkedFileDirty ? ' • unsaved changes' : ''}
                </span>
              )}
            </div>
            {fileSyncSupported ? (
              linkedFile ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onSaveLinkedFile}
                    disabled={!linkedFileDirty}
                    title="Write the current layout back to the linked file"
                    className="px-2.5 py-1 text-xs font-semibold text-black bg-[#FF9900] rounded-md hover:brightness-110 disabled:opacity-35 disabled:pointer-events-none inline-flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save to file
                  </button>
                  <button
                    type="button"
                    onClick={onReloadLinkedFile}
                    title="Reload the layout from the linked file (discards unsaved edits)"
                    className={`px-2.5 py-1 text-xs font-medium rounded-md border inline-flex items-center gap-1.5 ${
                      linkedFileChanged
                        ? 'text-black bg-[#FF9900] border-[#FF9900] hover:brightness-110'
                        : 'text-neutral-200 bg-[#1A1E28] border-[#2A3040] hover:bg-[#232836]'
                    }`}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {linkedFileChanged ? 'Reload (file changed)' : 'Reload from file'}
                  </button>
                  <button
                    type="button"
                    onClick={onUnlinkFile}
                    title="Stop watching this file"
                    className="px-2.5 py-1 text-xs text-neutral-400 hover:text-white inline-flex items-center gap-1.5"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    Unlink
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onLinkFile}
                    title="Open a .lcars.json and watch it for changes from the MCP server"
                    className="px-2.5 py-1 text-xs font-medium text-neutral-200 bg-[#1A1E28] border border-[#2A3040] rounded-md hover:bg-[#232836] inline-flex items-center gap-1.5"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Link a file…
                  </button>
                  <span className="text-[11px] text-neutral-500">
                    The Studio watches the linked file and offers to reload when the MCP server edits it.
                  </span>
                </div>
              )
            ) : (
              <p className="text-[11px] text-neutral-500 leading-relaxed">
                File watching needs the File System Access API (Chromium). This
                browser can still load and download .lcars.json files above.
              </p>
            )}
          </div>

          {/* Layout list */}
          <ul className="space-y-1.5">
            {names.map((name) => {
              const doc = store.layouts[name];
              const isActive = name === store.activeName;
              return (
                <li
                  key={name}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border ${
                    isActive
                      ? 'bg-[#191D28] border-[#FF9900]'
                      : 'bg-[#141720] border-[#232836]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSwitchLayout(name);
                      onPlayTone('tick');
                    }}
                    className="flex-1 min-w-0 text-left"
                    title={isActive ? 'Currently open' : 'Open this layout'}
                  >
                    {renaming === name ? (
                      <span
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              run(() => {
                                onRenameLayout(name, renameValue);
                                setRenaming(null);
                              });
                            } else if (e.key === 'Escape') {
                              setRenaming(null);
                            }
                          }}
                          aria-label="Rename layout"
                          className="flex-1 min-w-0 bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
                        />
                        <button
                          type="button"
                          title="Save new name"
                          onClick={() =>
                            run(() => {
                              onRenameLayout(name, renameValue);
                              setRenaming(null);
                            })
                          }
                          className="p-1 text-emerald-400 hover:text-emerald-300"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ) : (
                      <>
                        <span className="block text-xs font-medium text-neutral-100 truncate">
                          {name}
                          {isActive && (
                            <span className="ml-2 text-[10px] font-semibold text-[#FF9900] uppercase tracking-wide">
                              Open
                            </span>
                          )}
                        </span>
                        <span className="block text-[11px] text-neutral-500 truncate tabular-nums">
                          {doc.widgets.length} widgets · {doc.config.columns}×{doc.config.rows} grid
                          {' · '}
                          {doc.config.themeId === 'custom' && doc.config.customTheme
                            ? doc.config.customTheme.name
                            : doc.config.themeId}
                        </span>
                      </>
                    )}
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      title="Download as .lcars.json"
                      onClick={() => downloadLayoutFile(doc)}
                      className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-[#1E222E] transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Duplicate layout"
                      onClick={() =>
                        run(() => {
                          onDuplicateLayout(name);
                          onPlayTone('confirm');
                        })
                      }
                      className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-[#1E222E] transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Rename layout"
                      onClick={() => {
                        setRenaming(name);
                        setRenameValue(name);
                        setError(null);
                      }}
                      className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-[#1E222E] transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title={names.length <= 1 ? 'Cannot delete the only layout' : 'Delete layout'}
                      disabled={names.length <= 1}
                      onClick={() =>
                        run(() => {
                          onDeleteLayout(name);
                          onPlayTone('tick');
                        })
                      }
                      className="p-1.5 rounded-md text-neutral-400 hover:text-red-400 hover:bg-[#1E222E] disabled:opacity-35 disabled:pointer-events-none transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          <p className="text-[11px] text-neutral-500 leading-relaxed">
            File name for “{store.layouts[store.activeName]?.config.title ?? 'layout'}”:{' '}
            <span className="font-code text-neutral-400">
              {layoutFileName(store.layouts[store.activeName])}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
};
