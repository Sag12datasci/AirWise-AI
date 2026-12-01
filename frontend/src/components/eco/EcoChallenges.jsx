
import {
  Bike,
  Zap,
  Droplets,
  TrainFront,
  Recycle,
  Leaf,
  Trophy,
  Award,
  Circle,
  CheckCircle2,
  RotateCcw
} from "lucide-react";

import { ecoChallenges } from "../../data/ecoData";

const icons = {
  bike: Bike,
  zap: Zap,
  droplets: Droplets,
  "train-front": TrainFront,
  recycle: Recycle,
  leaf: Leaf
};

export default function EcoChallenges({
  completed,
  onToggle,
  onReset
}) {
  const completedItems = ecoChallenges.filter(
    challenge => completed.includes(challenge.id)
  );

  const earnedPoints = completedItems.reduce(
    (total, challenge) => total + challenge.points,
    0
  );

  const totalPoints = ecoChallenges.reduce(
    (total, challenge) => total + challenge.points,
    0
  );

  const progress =
    completedItems.length / ecoChallenges.length * 100;

  return (
    <section className="eco-card">

      <div className="eco-section-heading">

        <div>
          <h2>Eco Challenges</h2>
          <p>Build sustainable habits and earn rewards</p>
        </div>

        <Trophy size={24} />

      </div>

      <div className="eco-reward-card">

        <div className="eco-reward-heading">

          <div>
            <span>Eco Points Earned</span>
            <h3>{earnedPoints} XP</h3>
            <p>Out of {totalPoints} available XP</p>
          </div>

          <Award size={48} />

        </div>

        <div
          className="eco-progress-track"
          role="progressbar"
          aria-label="Eco challenge progress"
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div style={{ width: `${progress}%` }} />
        </div>

        <p>
          {completedItems.length} of {ecoChallenges.length}
          {" "}challenges completed
        </p>

      </div>

      <div className="eco-challenge-list">

        {ecoChallenges.map(challenge => {
          const Icon = icons[challenge.icon] || Leaf;

          const checked = completed.includes(
            challenge.id
          );

          return (
            <button
              type="button"
              key={challenge.id}
              className={`eco-challenge-item ${
                checked ? "eco-challenge-completed" : ""
              }`}
              onClick={() => onToggle(challenge.id)}
              aria-pressed={checked}
            >

              <div className="eco-feature-icon">
                <Icon size={22} />
              </div>

              <div className="eco-challenge-content">

                <h3>{challenge.title}</h3>

                <p>{challenge.description}</p>

                <span>+{challenge.points} XP</span>

              </div>

              {checked
                ? <CheckCircle2 size={24} />
                : <Circle size={24} />}

            </button>
          );
        })}

      </div>

      {progress === 100 && (
        <div className="eco-completion-message">
          <Trophy size={22} />
          All eco challenges completed!
        </div>
      )}

      <button
        type="button"
        className="eco-reset-button"
        onClick={onReset}
      >
        <RotateCcw size={17} />
        Reset Challenges
      </button>

      <p className="eco-chart-note">
        Eco Points are motivational rewards,
        not measured environmental savings.
      </p>

    </section>
  );
}
