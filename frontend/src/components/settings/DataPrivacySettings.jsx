import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";

import {
  ShieldCheck,
  Database,
  Download,
  Upload,
  RotateCcw,
  Trash2,
  HardDrive,
  LockKeyhole,
  Info
} from "lucide-react";

import {
  getStorageSummary,
  exportApplicationData,
  importApplicationData,
  clearApplicationData
} from "../../utils/dataManagement";

function readStorageSummary() {
  try {
    return getStorageSummary();
  } catch {
    return null;
  }
}

export default function DataPrivacySettings({
  onReset,
  onImported
}) {
  const [summary, setSummary] = useState(readStorageSummary);
  const [feedback, setFeedback] = useState("");
  const [confirmAction, setConfirmAction] = useState(null);
  const fileInputRef = useRef(null);
  const resetButtonRef = useRef(null);
  const clearButtonRef = useRef(null);
  const dialogRef = useRef(null);
  const cancelDialogButtonRef = useRef(null);
  const previousConfirmFocusRef = useRef(null);

  const closeConfirmDialog = useCallback(() => {
    setConfirmAction(null);
    requestAnimationFrame(() => {
      previousConfirmFocusRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!confirmAction) return;
    cancelDialogButtonRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeConfirmDialog();
        return;
      }
      if (event.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll("button:not([disabled])");
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [confirmAction, closeConfirmDialog]);

  function refreshSummary() {
    setSummary(readStorageSummary());
  }

  function handleExport() {
    try {
      exportApplicationData();
      setFeedback(
        "Backup download initiated. Note: exported files contain your private conversations and preferences, and exclude AI health-sharing consent."
      );
    } catch {
      setFeedback("Unable to export application data.");
    }
  }

  function handleImportClick() {
    fileInputRef.current?.click();
  }

  async function handleFileSelected(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setFeedback("Selected backup file exceeds the 2 MB limit.");
      return;
    }

    try {
      const text = await file.text();
      const result = importApplicationData(text);
      if (!result.success) {
        setFeedback(result.error || "Backup import failed.");
        return;
      }

      refreshSummary();
      if (typeof onImported === "function") {
        onImported();
      }
      setFeedback(
        `Restored ${result.restoredKeys.length} data section(s). For privacy, AI health-preference sharing has been reset to off — re-enable it in AI Assistant if desired.`
      );
    } catch {
      setFeedback("Unable to read backup file. Existing data was preserved.");
    }
  }

  function handleReset() {
    previousConfirmFocusRef.current = resetButtonRef.current;
    setConfirmAction({
      id: "reset",
      title: "Reset preferences to defaults?",
      description:
        "Reset all preferences to their default values? Your journeys and chat history will be preserved.",
      confirmLabel: "Reset Preferences",
      tone: "primary"
    });
  }

  function handleClearData() {
    previousConfirmFocusRef.current = clearButtonRef.current;
    setConfirmAction({
      id: "clear",
      title: "Delete all local AirWise AI data?",
      description:
        "Delete all locally stored AirWise AI data, including settings, chats and journey history? This action cannot be undone.",
      confirmLabel: "Clear Data",
      tone: "danger"
    });
  }

  function handleConfirmExecute() {
    const actionId = confirmAction?.id;
    setConfirmAction(null);

    if (actionId === "reset") {
      onReset();
      refreshSummary();
      setFeedback("Default preferences restored.");
      requestAnimationFrame(() => resetButtonRef.current?.focus());
    } else if (actionId === "clear") {
      const success = clearApplicationData();
      if (success) {
        window.location.reload();
      } else {
        setFeedback("Unable to completely clear application data.");
        requestAnimationFrame(() => clearButtonRef.current?.focus());
      }
    }
  }

  return (
    <section className="settings-card">
      <div className="settings-section-heading">
        <div>
          <h2>Data & Privacy</h2>

          <p>Manage your locally stored information</p>
        </div>

        <ShieldCheck size={24} />
      </div>

      <div className="settings-storage-grid">
        <article className="settings-storage-card">
          <div className="settings-feature-icon">
            <HardDrive size={23} />
          </div>

          <span>Estimated Storage Used</span>

          <strong>{summary ? summary.totalKB : "Unavailable"}</strong>

          <span>KB</span>
        </article>

        <article className="settings-storage-card">
          <div className="settings-feature-icon">
            <Database size={23} />
          </div>

          <span>Stored Data Categories</span>

          <strong>{summary ? summary.totalKeys : "Unavailable"}</strong>

          <span>Storage entries</span>
        </article>
      </div>

      <div className="settings-privacy-panel">
        <LockKeyhole size={24} />

        <div>
          <h3>Local Data Storage</h3>

          <p>
            Your settings, conversations, planner activities, eco journeys, and
            notifications are stored locally in this browser with no tracking
            cookies or analytics. When you send a message in AI Assistant, your
            prompt and selected city (plus general health sensitivity preferences
            only if explicitly opted in) are processed through the backend by the
            Google Gemini API.
          </p>

          <p>
            Local storage is not encrypted by AirWise AI. Avoid entering
            confidential or sensitive personal information.
          </p>
        </div>
      </div>

      <div className="settings-data-actions">
        <div className="settings-data-action">
          <div className="settings-option-content">
            <div className="settings-feature-icon">
              <Download size={21} />
            </div>

            <div>
              <h3>Export Your Data</h3>

              <p>
                Download a JSON backup of your locally stored application data.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="settings-action-button"
            onClick={handleExport}
          >
            <Download size={17} />
            Export
          </button>
        </div>

        <div className="settings-data-action">
          <div className="settings-option-content">
            <div className="settings-feature-icon">
              <Upload size={21} />
            </div>

            <div>
              <h3>Import Backup</h3>

              <p>
                Restore validated AirWise AI settings, chats, planner, eco, and
                notification history from a JSON backup.
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            id="settings-backup-import-file"
            name="backupFile"
            type="file"
            accept="application/json,.json"
            aria-label="Import backup JSON file"
            style={{ display: "none" }}
            onChange={handleFileSelected}
          />

          <button
            type="button"
            className="settings-action-button"
            onClick={handleImportClick}
          >
            <Upload size={17} />
            Import
          </button>
        </div>

        <div className="settings-data-action">
          <div className="settings-option-content">
            <div className="settings-feature-icon">
              <RotateCcw size={21} />
            </div>

            <div>
              <h3>Reset Preferences</h3>

              <p>
                Restore default settings without deleting other saved records.
              </p>
            </div>
          </div>

          <button
            ref={resetButtonRef}
            type="button"
            className="settings-action-button"
            onClick={handleReset}
          >
            <RotateCcw size={17} />
            Reset
          </button>
        </div>

        <div className="settings-data-action">
          <div className="settings-option-content">
            <div className="settings-feature-icon danger">
              <Trash2 size={21} />
            </div>

            <div>
              <h3>Clear Application Data</h3>

              <p>Permanently remove locally stored AirWise AI records.</p>
            </div>
          </div>

          <button
            ref={clearButtonRef}
            type="button"
            className="settings-action-button danger"
            onClick={handleClearData}
          >
            <Trash2 size={17} />
            Clear Data
          </button>
        </div>
      </div>

      {feedback && (
        <p className="settings-data-feedback" role="status" aria-live="polite">
          {feedback}
        </p>
      )}

      {confirmAction && createPortal(
        <div
          className="settings-confirm-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeConfirmDialog();
            }
          }}
        >
          <section
            ref={dialogRef}
            className="settings-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="settings-confirm-title"
            aria-describedby="settings-confirm-desc"
          >
            <h3 id="settings-confirm-title">{confirmAction.title}</h3>
            <p id="settings-confirm-desc">{confirmAction.description}</p>

            <div className="settings-confirm-actions">
              <button
                ref={cancelDialogButtonRef}
                type="button"
                className="settings-action-button"
                onClick={closeConfirmDialog}
              >
                Cancel
              </button>

              <button
                type="button"
                className={`settings-action-button ${confirmAction.tone}`}
                onClick={handleConfirmExecute}
              >
                {confirmAction.confirmLabel}
              </button>
            </div>
          </section>
        </div>,
        document.body
      )}

      <div className="settings-info-note">
        <Info size={18} />

        <span>
          Exported backups may contain private conversation history and personal
          preferences — store them securely. AI health-preference sharing consent
          is never restored automatically and must be re-enabled manually.
        </span>
      </div>
    </section>
  );
}
