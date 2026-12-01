
import { Leaf, Sprout } from "lucide-react";

export default function EcoImpactHero() {
  return (
    <section className="eco-hero">

      <div className="eco-hero-content">

        <div className="eco-hero-label">
          <Leaf size={18} />
          Your Environmental Journey
        </div>

        <h2>Make every journey count.</h2>

        <p>
          Explore lower-emission alternatives,
          understand your environmental impact
          and build sustainable everyday habits.
        </p>

        <div className="eco-hero-tag">
          <Sprout size={17} />
          Small actions matter
        </div>

      </div>

      <div className="eco-hero-illustration">

        <svg
          viewBox="0 0 200 200"
          aria-hidden="true"
        >
          <circle
            cx="100"
            cy="95"
            r="82"
            fill="#C8F1F5"
          />

          <circle
            cx="145"
            cy="48"
            r="19"
            fill="#F3D987"
          />

          <path
            d="M18 125 Q65 90 105 125 T182 118
               L182 175 L18 175 Z"
            fill="#B2DFA2"
          />

          <path
            d="M18 150 Q65 120 110 150 T182 142
               L182 180 L18 180 Z"
            fill="#65B741"
          />

          <path
            d="M100 155 Q90 105 110 55"
            stroke="#0D858C"
            strokeWidth="6"
            fill="none"
            strokeLinecap="round"
          />

          <path
            d="M101 110 Q48 110 50 60
               Q103 60 101 110"
            fill="#65B741"
          />

          <path
            d="M105 90 Q100 40 155 32
               Q155 82 105 90"
            fill="#0D858C"
          />

          <path
            d="M78 150 L122 150 L115 185 L85 185 Z"
            fill="#173B4D"
          />

        </svg>

      </div>

    </section>
  );
}
