
import { UserRound, Mail, ShieldCheck } from "lucide-react";

export default function ProfileSettings({
  profile,
  onChange
}) {
  const initials = profile.name.trim()
    ? profile.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(word => word[0].toUpperCase())
        .join("")
    : "";

  return (
    <section className="settings-card">

      <div className="settings-section-heading">
        <div>
          <h2>Your Profile</h2>
          <p>Manage your personal workspace</p>
        </div>

        <UserRound size={24} />
      </div>

      <div className="settings-profile-preview">

        <div className="settings-avatar">
          {initials || <UserRound size={32} />}
        </div>

        <div className="settings-profile-details">
          <h3>{profile.name.trim() || "AirWise User"}</h3>

          <p>
            {profile.email || "Personal workspace"}
          </p>

          <span className="settings-profile-badge">
            Local Profile
          </span>
        </div>

      </div>

      <div className="settings-form-grid">

        <label className="settings-field">
          <span>Full Name</span>

          <div className="settings-input-wrapper">
            <UserRound size={18} />

            <input
              id="settings-profile-name"
              name="profileName"
              type="text"
              placeholder="Enter your name"
              value={profile.name}
              maxLength={60}
              autoComplete="name"
              onChange={event =>
                onChange("name", event.target.value)
              }
            />
          </div>
        </label>

        <label className="settings-field">
          <span>Email Address (Optional)</span>

          <div className="settings-input-wrapper">
            <Mail size={18} />

            <input
              id="settings-profile-email"
              name="profileEmail"
              type="email"
              placeholder="Enter your email"
              value={profile.email}
              maxLength={254}
              autoComplete="email"
              onChange={event =>
                onChange("email", event.target.value)
              }
            />
          </div>
        </label>

      </div>

      <div className="settings-info-note">
        <ShieldCheck size={18} />

        <span>
          Your profile is stored locally in this browser.
          No online account is required.
        </span>
      </div>

    </section>
  );
}
