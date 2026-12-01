
import { useState, useRef } from "react";

import {
  CheckCircle2,
  Circle,
  RotateCcw,
  ClipboardCheck
} from "lucide-react";

import { indoorChecklist } from "../../data/indoorData";
import {
  loadIndoorChecklist,
  saveIndoorChecklist
} from "../../utils/indoorStorage";

export default function IndoorChecklist() {
  const [completed, setCompleted] = useState(
    loadIndoorChecklist
  );

  const [storageError, setStorageError] = useState(false);

  const completedRef = useRef(completed);

  function updateCompleted(updater) {
    const next = updater(completedRef.current);
    completedRef.current = next;
    setCompleted(next);
    setStorageError(!saveIndoorChecklist(next));
  }

  function toggleTask(id) {
    updateCompleted(previous =>
      previous.includes(id)
        ? previous.filter(item => item !== id)
        : [...previous, id]
    );
  }

  function resetChecklist() {
    if (window.confirm("Reset your home checklist?")) {
      updateCompleted(() => []);
    }
  }

  const progress = Math.round(
    completed.length / indoorChecklist.length * 100
  );

  return (
    <section className="indoor-checklist-card">

      <div className="indoor-trend-heading">

        <div className="indoor-section-heading">
          <h2>Healthy Home Checklist</h2>
          <p>Build healthier indoor habits</p>
        </div>

        <button
          type="button"
          className="indoor-reset-button"
          onClick={resetChecklist}
          aria-label="Reset checklist"
        >
          <RotateCcw size={19} />
        </button>

      </div>

      <div className="indoor-checklist-progress">

        <div className="indoor-progress-label">
          <span>
            <ClipboardCheck size={18} />
            Checklist Progress
          </span>

          <strong>
            {completed.length}/{indoorChecklist.length}
          </strong>
        </div>

        <div
          className="indoor-progress-track"
          role="progressbar"
          aria-label="Checklist progress"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div style={{ width: `${progress}%` }} />
        </div>

      </div>

      <div className="indoor-checklist-items">

        {indoorChecklist.map(task => {
          const checked = completed.includes(task.id);

          return (
            <button
              type="button"
              key={task.id}
              className={`indoor-checklist-item ${
                checked ? "indoor-task-completed" : ""
              }`}
              onClick={() => toggleTask(task.id)}
              aria-pressed={checked}
            >

              {checked
                ? <CheckCircle2 size={24} />
                : <Circle size={24} />}

              <div>
                <h3>{task.title}</h3>
                <p>{task.description}</p>
              </div>

            </button>
          );
        })}

      </div>

      {progress === 100 && (
        <div className="indoor-completion-message">
          <CheckCircle2 size={20} />
          All healthy home tasks completed!
        </div>
      )}

      {storageError && (
        <p className="indoor-info-note" role="alert">
          Checklist progress could not be saved.
        </p>
      )}

    </section>
  );
}
