import { Wind, Info } from "lucide-react";

const pollutantDetails = {
  "PM2.5": {
    title: "Fine Particulate Matter",
    color: "#0D858C"
  },
  "PM10": {
    title: "Coarse Particulate Matter",
    color: "#65B741"
  },
  "NO₂": {
    title: "Nitrogen Dioxide",
    color: "#D68A36"
  },
  "O₃": {
    title: "Ground-level Ozone",
    color: "#438DC9"
  },
  "CO": {
    title: "Carbon Monoxide",
    color: "#8268C7"
  },
  "SO₂": {
    title: "Sulfur Dioxide",
    color: "#C69C32"
  }
};

export default function PollutantCards({ data = [], metadata = null, loading = false }) {
  return (
    <section className="pollutants-section">
      <div className="section-heading">
        <div>
          <h2>Air Pollutants</h2>
          <p>
            {metadata?.averaging_window
              ? `CPCB averaging: ${metadata.averaging_window}`
              : "Understand what is in the air around you."}
          </p>
        </div>
        <Info size={20} aria-hidden="true" />
      </div>

      <div className="pollutants-grid">
        {data.map((pollutant) => {
          const details = pollutantDetails[pollutant.name];
          const hasValue =
            typeof pollutant.value === "number" && Number.isFinite(pollutant.value);

          return (
            <article
              className="pollutant-card"
              key={pollutant.name}
            >
              <div className="pollutant-header">
                <span className="pollutant-symbol">
                  {pollutant.name}
                </span>

                <Wind size={20} color={details?.color} aria-hidden="true" />
              </div>

              <p className="pollutant-name">
                {details?.title || pollutant.name}
                {pollutant.averaging_period ? ` (${pollutant.averaging_period})` : ""}
              </p>

              <div className="pollutant-reading">
                <strong>
                  {loading ? "…" : hasValue ? pollutant.value : "Unavailable"}
                </strong>
                {hasValue && <span>{pollutant.unit}</span>}
              </div>

              <div
                className="pollutant-accent"
                style={{ background: details?.color }}
              />
            </article>
          );
        })}
      </div>
    </section>
  );
}
