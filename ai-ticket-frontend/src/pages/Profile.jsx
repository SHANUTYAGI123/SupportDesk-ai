import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { User, Wrench, Plus, X, Save, Loader2, ShieldCheck, Mail } from "lucide-react";

export default function ProfilePage() {
  const [profile, setProfile] = useState(null);
  const [skills, setSkills] = useState([]);
  const [newSkill, setNewSkill] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const navigate = useNavigate();

  const token = localStorage.getItem("token");

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await fetch(`${import.meta.env.VITE_SERVER_URL}/api/auth/profile`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          navigate("/login");
          return;
        }
        const data = await res.json();
        if (res.ok && data.user) {
          setProfile(data.user);
          setSkills(data.user.skills || []);
          localStorage.setItem("user", JSON.stringify(data.user));
        }
      } catch (err) {
        console.error("Failed to fetch profile:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [navigate, token]);

  const handleAddSkill = () => {
    const trimmed = newSkill.trim();
    if (!trimmed) return;
    const additions = trimmed
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s && !skills.some((existing) => existing.toLowerCase() === s.toLowerCase()));
    if (additions.length > 0) {
      setSkills([...skills, ...additions]);
    }
    setNewSkill("");
    setStatusMsg("");
  };

  const handleRemoveSkill = (skillToRemove) => {
    setSkills(skills.filter((s) => s !== skillToRemove));
    setStatusMsg("");
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg("");
    try {
      const res = await fetch(`${import.meta.env.VITE_SERVER_URL}/api/auth/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ skills }),
      });
      const data = await res.json();
      if (res.ok) {
        setProfile(data.user);
        setSkills(data.user.skills || []);
        localStorage.setItem("user", JSON.stringify(data.user));
        setStatusMsg("Skills updated successfully!");
      } else {
        alert(data.error || data.message || "Failed to update profile");
      }
    } catch (err) {
      console.error("Error updating profile:", err);
      alert("Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-base-200">
        <span className="loading loading-spinner loading-lg text-primary"></span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-base-200 pt-24 pb-12 px-4 sm:px-6 font-sans">
      <div className="max-w-2xl mx-auto">
        <div className="card bg-base-100 shadow-xl border border-base-300 overflow-hidden">
          <div className="bg-gradient-to-r from-primary/10 via-secondary/10 to-accent/10 p-6 sm:p-8 border-b border-base-200 flex items-center gap-4">
            <div className="h-16 w-16 rounded-2xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
              <User size={32} />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-extrabold truncate">{profile?.email}</h1>
              <div className="flex items-center gap-2 mt-1">
                <span className="badge badge-primary badge-sm uppercase font-bold tracking-wider gap-1">
                  <ShieldCheck size={12} /> {profile?.role}
                </span>
                <span className="text-xs text-base-content/60 flex items-center gap-1">
                  <Mail size={12} /> Account Profile
                </span>
              </div>
            </div>
          </div>

          <form onSubmit={handleSave} className="card-body p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="text-lg font-bold flex items-center gap-2 mb-1">
                <Wrench size={18} className="text-primary" />
                Your Skills
              </h2>
              <p className="text-sm text-base-content/60 mb-4">
                {profile?.role === "moderator"
                  ? "Tickets matching these skills are automatically routed to you."
                  : "Manage your technical skills profile."}
              </p>

              <div className="flex gap-2 mb-4">
                <input
                  type="text"
                  value={newSkill}
                  onChange={(e) => setNewSkill(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddSkill();
                    }
                  }}
                  placeholder="Add skill (e.g. React, database, Node.js)"
                  className="input input-bordered flex-1 bg-base-200"
                />
                <button
                  type="button"
                  onClick={handleAddSkill}
                  className="btn btn-outline btn-primary gap-1"
                >
                  <Plus size={16} /> Add
                </button>
              </div>

              <div className="flex flex-wrap gap-2 min-h-[2.5rem] p-3 rounded-xl bg-base-200/70 border border-base-300">
                {skills.length === 0 ? (
                  <span className="text-sm text-base-content/50">No skills added yet.</span>
                ) : (
                  skills.map((skill) => (
                    <span
                      key={skill}
                      className="badge badge-lg bg-primary/15 text-primary border-primary/30 gap-1.5 py-3"
                    >
                      {skill}
                      <button
                        type="button"
                        onClick={() => handleRemoveSkill(skill)}
                        className="hover:text-error transition-colors"
                        aria-label={`Remove ${skill}`}
                      >
                        <X size={14} />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>

            {statusMsg && (
              <div className="alert alert-success text-sm py-2.5">
                <span>{statusMsg}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="btn btn-primary shadow-lg shadow-primary/30 gap-2"
              >
                {saving ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Saving...
                  </>
                ) : (
                  <>
                    <Save size={16} /> Save Skills
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
