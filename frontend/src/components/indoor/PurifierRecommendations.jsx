
import { useState } from "react";

import {
  Fan,
  ShieldCheck,
  Calculator,
  Info
} from "lucide-react";

export default function PurifierRecommendations() {
  const [length, setLength] = useState("4");
  const [width, setWidth] = useState("3");
  const [height, setHeight] = useState("2.8");
  const [ach, setAch] = useState("5");

  const dimensions = [
    Number(length),
    Number(width),
    Number(height)
  ];

  const valid = dimensions.every(
    value => Number.isFinite(value) && value > 0
  );

  const volume = valid
    ? dimensions.reduce((a, b) => a * b, 1)
    : 0;

  const cadr = Math.ceil(volume * Number(ach));

  return (
    <section className="indoor-advice-card">

      <div className="indoor-section-heading">
        <h2>Air Purifier Guidance</h2>
        <p>Estimate filtration capacity for your room</p>
      </div>

      <div className="indoor-advice-item">

        <div className="indoor-advice-icon">
          <ShieldCheck size={22} />
        </div>

        <div>
          <h3>HEPA Filtration</h3>
          <p>
            Consider a properly sized HEPA air purifier
            to reduce airborne particles. Avoid
            ozone-generating air cleaners.
          </p>
        </div>

      </div>

      <div className="purifier-calculator">

        <div className="purifier-calculator-heading">
          <Calculator size={20} />
          <h3>CADR Calculator</h3>
        </div>

        <div className="purifier-input-grid">

          <label>
            Length (m)
            <input
              id="cadr-room-length"
              name="roomLength"
              type="number"
              min="0.1"
              step="0.1"
              value={length}
              onChange={e => setLength(e.target.value)}
            />
          </label>

          <label>
            Width (m)
            <input
              id="cadr-room-width"
              name="roomWidth"
              type="number"
              min="0.1"
              step="0.1"
              value={width}
              onChange={e => setWidth(e.target.value)}
            />
          </label>

          <label>
            Height (m)
            <input
              id="cadr-room-height"
              name="roomHeight"
              type="number"
              min="0.1"
              step="0.1"
              value={height}
              onChange={e => setHeight(e.target.value)}
            />
          </label>

          <label>
            Target ACH
            <select
              id="cadr-target-ach"
              name="targetAch"
              value={ach}
              onChange={e => setAch(e.target.value)}
            >
              <option value="3">3 ACH</option>
              <option value="4">4 ACH</option>
              <option value="5">5 ACH</option>
              <option value="6">6 ACH</option>
            </select>
          </label>

        </div>

        {valid ? (
          <div className="purifier-result">

            <Fan size={32} />

            <div>
              <span>Estimated Target CADR</span>
              <strong>{cadr} m³/h</strong>
              <p>
                Room volume: {volume.toFixed(1)} m³
              </p>
            </div>

          </div>
        ) : (
          <p className="indoor-info-note">
            Enter valid positive room dimensions.
          </p>
        )}

      </div>

      <div className="indoor-info-note">
        <Info size={17} />
        <span>
          This is an approximate sizing calculation.
          Particle filtration does not remove CO₂
          or replace necessary ventilation.
        </span>
      </div>

    </section>
  );
}
