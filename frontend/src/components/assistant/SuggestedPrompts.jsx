
import {
  Wind,
  Footprints,
  House,
  Leaf,
  HeartPulse,
  CalendarDays,
  Sparkles
} from "lucide-react";

import { suggestedPrompts } from "../../data/assistantData";

const icons = {
  wind: Wind,
  footprints: Footprints,
  house: House,
  leaf: Leaf,
  "heart-pulse": HeartPulse,
  "calendar-days": CalendarDays
};

export default function SuggestedPrompts({ onSelect, disabled }) {
  return (
    <section className="suggested-prompts">

      <div className="assistant-welcome">
        <div className="welcome-icon">
          <Sparkles size={34} />
        </div>

        <h2>How can I help you today?</h2>

        <p>
          Your personal guide to cleaner air
          and healthier living.
        </p>
      </div>

      <div className="prompt-grid">
        {suggestedPrompts.map(item => {
          const Icon = icons[item.icon] || Sparkles;

          return (
            <button
              type="button"
              className="prompt-card"
              key={item.id}
              disabled={disabled}
              onClick={() => onSelect(item.prompt)}
            >
              <Icon size={24} />
              <h3>{item.title}</h3>
              <p>{item.prompt}</p>
            </button>
          );
        })}
      </div>

    </section>
  );
}
