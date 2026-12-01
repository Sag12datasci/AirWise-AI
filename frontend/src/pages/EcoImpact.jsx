
import { useState, useEffect, useRef } from "react";

import EcoHeader from "../components/eco/EcoHeader";
import EcoImpactHero from "../components/eco/EcoImpactHero";
import CarbonCalculator from "../components/eco/CarbonCalculator";
import TransportComparison from "../components/eco/TransportComparison";
import SustainableAlternatives from "../components/eco/SustainableAlternatives";
import EcoChallenges from "../components/eco/EcoChallenges";
import ImpactHistory from "../components/eco/ImpactHistory";
import ImpactSummary from "../components/eco/ImpactSummary";

import { ecoData } from "../data/ecoData";

import {
  loadEcoProgress,
  saveEcoProgress
} from "../utils/ecoStorage";

import {
  createJourney
} from "../utils/ecoUtils";

import "../styles/eco.css";

export default function EcoImpact() {
  const [distance, setDistance] = useState("10");

  const [selectedMode, setSelectedMode] =
    useState("metro");

  const [baselineMode, setBaselineMode] =
    useState(ecoData.defaultBaseline);

  const [progress, setProgress] =
    useState(loadEcoProgress);

  const [storageError, setStorageError] =
    useState(false);

  const [feedback, setFeedback] =
    useState("");

  const progressRef = useRef(progress);

  useEffect(() => {
    if (!feedback) return;

    const timer = setTimeout(() => {
      setFeedback("");
    }, 3500);

    return () => clearTimeout(timer);
  }, [feedback]);

  function updateProgress(updater) {
    const next = updater(progressRef.current);
    progressRef.current = next;
    setProgress(next);
    setStorageError(!saveEcoProgress(next));
  }

  function handleToggleChallenge(id) {
    updateProgress(previous => ({
      ...previous,

      completedChallenges:
        previous.completedChallenges.includes(id)
          ? previous.completedChallenges.filter(
              item => item !== id
            )
          : [...previous.completedChallenges, id]
    }));
  }

  function handleResetChallenges() {
    if (!window.confirm("Reset all eco challenges?")) {
      return;
    }

    updateProgress(previous => ({
      ...previous,
      completedChallenges: []
    }));
  }

  function handleSaveJourney() {
    const journey = createJourney(
      distance,
      selectedMode,
      baselineMode
    );

    if (!journey) {
      setFeedback("Please enter valid journey details.");
      return;
    }

    const confirmed = window.confirm(
      "Confirm that you have completed this journey?"
    );

    if (!confirmed) return;

    updateProgress(previous => ({
      ...previous,

      journeys: [
        journey,
        ...previous.journeys
      ]
    }));

    setFeedback("Journey added to your history.");
  }

  function handleDeleteJourney(id) {
    if (!window.confirm("Delete this journey?")) {
      return;
    }

    updateProgress(previous => ({
      ...previous,

      journeys: previous.journeys.filter(
        journey => journey.id !== id
      )
    }));

    setFeedback("Journey deleted.");
  }

  function handleClearHistory() {
    if (!window.confirm(
      "Delete all saved journeys? This cannot be undone."
    )) {
      return;
    }

    updateProgress(previous => ({
      ...previous,
      journeys: []
    }));

    setFeedback("Journey history cleared.");
  }

  return (
    <section className="eco-page">

      <EcoHeader
        location={ecoData.location}
        isDemo={ecoData.isDemo}
      />

      <EcoImpactHero />

      <ImpactSummary
        journeys={progress.journeys}
      />

      <div className="eco-two-column">

        <CarbonCalculator
          distance={distance}
          selectedMode={selectedMode}
          baselineMode={baselineMode}
          onDistanceChange={setDistance}
          onModeChange={setSelectedMode}
          onBaselineChange={setBaselineMode}
          onSaveJourney={handleSaveJourney}
        />

        <TransportComparison
          distance={distance}
          selectedMode={selectedMode}
        />

      </div>

      <ImpactHistory
        journeys={progress.journeys}
        onDelete={handleDeleteJourney}
        onClear={handleClearHistory}
      />

      <SustainableAlternatives />

      <EcoChallenges
        completed={progress.completedChallenges}
        onToggle={handleToggleChallenge}
        onReset={handleResetChallenges}
      />

      {feedback && (
        <div className="eco-feedback-toast" role="status">
          {feedback}
        </div>
      )}

      {storageError && (
        <p className="eco-info-note" role="alert">
          Your eco progress could not be saved.
          Changes may be lost after refreshing.
        </p>
      )}

    </section>
  );
}
