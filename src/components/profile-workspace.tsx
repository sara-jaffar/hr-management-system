"use client";

import { useState } from "react";
import type { MyProfile } from "@/app/actions/profile";
import { ProfileEditor } from "@/components/profile-editor";
import { ProfileView } from "@/components/profile-view";
import { profileCompletion } from "@/lib/profile";
import type { ProfileValues } from "@/lib/profile-schemas";

type ProfileWorkspaceProps = {
  initial: MyProfile;
  name: string;
  firstName: string;
  email: string;
  landingPath: string;
  welcome: boolean;
};

function hasProfile(profile: MyProfile): boolean {
  return profile.completedAt !== null || profile.values.jobTitle.trim() !== "";
}

export function ProfileWorkspace({ initial, name, firstName, email, landingPath, welcome }: ProfileWorkspaceProps) {
  const [saved, setSaved] = useState<MyProfile>(initial);
  const [mode, setMode] = useState<"view" | "edit">(hasProfile(initial) && !welcome ? "view" : "edit");
  const [editKey, setEditKey] = useState(0); // fresh editor state every time editing starts
  const [flash, setFlash] = useState<string | null>(null);

  const isSetup = !hasProfile(saved);

  function startEditing() {
    setFlash(null);
    setEditKey((key) => key + 1);
    setMode("edit");
  }

  function handleSaved(next: { values: ProfileValues; cvFileName: string | null }) {
    const completion = profileCompletion(next.values);
    setSaved({
      values: next.values,
      cvFileName: next.cvFileName,
      completion,
      completedAt: completion.complete ? (saved.completedAt ?? new Date().toISOString()) : null,
    });
    setFlash("Profile saved.");
    setMode("view");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (mode === "view") {
    return (
      <>
        {flash ? <p className="profile-flash" role="status">{flash}</p> : null}
        <ProfileView
          name={name}
          email={email}
          values={saved.values}
          cvFileName={saved.cvFileName}
          onEdit={startEditing}
        />
      </>
    );
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{welcome ? "WELCOME" : isSetup ? "SET UP" : "EDIT PROFILE"}</p>
          <h1>{welcome ? `Welcome, ${firstName}` : isSetup ? "Set up your profile" : "Edit your profile"}</h1>
          <p className="page-subtitle">
            {isSetup
              ? "Upload your CV and we'll fill in the details for you, or type them in yourself. HR uses this to place you in the right department."
              : "Change any detail, or upload a new CV to refresh them. Nothing changes until you press Save."}
          </p>
        </div>
      </div>
      <ProfileEditor
        key={editKey}
        initial={saved}
        landingPath={landingPath}
        onSaved={handleSaved}
        onCancel={isSetup ? undefined : () => setMode("view")}
      />
    </>
  );
}