import { memo } from "react";

import {
  Bus,
  Bike,
  Lightbulb,
  ShoppingBag,
  Flame,
  Users,
  Leaf
} from "lucide-react";

import {
  sustainableAlternatives
} from "../../data/ecoData";

const icons = {
  bus: Bus,
  bike: Bike,
  lightbulb: Lightbulb,
  "shopping-bag": ShoppingBag,
  flame: Flame,
  users: Users
};

function SustainableAlternatives() {
  return (
    <section className="eco-card">

      <div className="eco-section-heading">

        <div>
          <h2>Sustainable Alternatives</h2>
          <p>
            Everyday choices for a cleaner environment
          </p>
        </div>

        <Leaf size={24} />

      </div>

      <div className="eco-alternatives-grid">

        {sustainableAlternatives.map(item => {
          const Icon = icons[item.icon] || Leaf;

          return (
            <article
              key={item.id}
              className="eco-alternative-card"
            >

              <div className="eco-alternative-top">

                <div className="eco-feature-icon">
                  <Icon size={24} />
                </div>

                <span className="eco-category">
                  {item.category}
                </span>

              </div>

              <h3>{item.title}</h3>

              <p>{item.description}</p>

              <div className="eco-alternative-impact">
                <Leaf size={16} />
                <span>{item.impact}</span>
              </div>

            </article>
          );
        })}

      </div>

    </section>
  );
}

export default memo(SustainableAlternatives);
