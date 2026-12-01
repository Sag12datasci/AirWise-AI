
import { Leaf, MapPin } from "lucide-react";

export default function EcoHeader({ location, isDemo }) {
  return (
    <header className="eco-header">

      <div>
        <h1 className="page-heading">Eco Impact</h1>

        <p className="page-description">
          Small choices. A cleaner tomorrow.
        </p>
      </div>

      <div className="eco-header-info">

        <span>
          <Leaf size={17} />
          Sustainable Living
        </span>

        <span>
          <MapPin size={17} />
          {location}
        </span>

        {isDemo && (
          <span className="eco-demo-badge">
            Demo Factors
          </span>
        )}

      </div>

    </header>
  );
}
