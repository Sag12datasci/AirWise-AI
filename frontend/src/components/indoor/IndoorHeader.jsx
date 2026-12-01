import { House, MapPin } from "lucide-react";

export default function IndoorHeader({ location, isDemo }) {
  return (
    <header className="indoor-header">
      <div>
        <h1 className="page-heading">
          Indoor Air Quality
        </h1>

        <p className="page-description">
          A healthier atmosphere begins at home.
        </p>
      </div>

      <div className="indoor-header-info">
        <span>
          <House size={17} />
          Home Environment
        </span>

        <span>
          <MapPin size={17} />
          {location}
        </span>

        {isDemo && (
          <span className="indoor-demo-badge">
            Indoor Sensors: Demo Data
          </span>
        )}
      </div>
    </header>
  );
}
