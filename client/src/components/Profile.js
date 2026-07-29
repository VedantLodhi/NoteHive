import React, { useState, useEffect } from "react";
import "../css/Profile.css";
import PageLayout from "./layout/PageLayout";
import { useAuth } from "../context/ContextAuth";

const Profile = () => {
  const { user, updateProfile } = useAuth();
  const [error, setError] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [newBio, setNewBio] = useState("");
  const [newProfilePic, setNewProfilePic] = useState(null);
  const [newPhone, setNewPhone] = useState("");
  const [newLocation, setNewLocation] = useState("");

  useEffect(() => {
    if (!user) {
      setError(true);
      return;
    }
    setNewBio(user.bio || "");
    setNewPhone(user.phone || "");
    setNewLocation(user.location || "");
  }, [user]);

  const handleSave = async () => {
    try {
      await updateProfile({
        bio: newBio,
        phone: newPhone,
        location: newLocation,
        profilePic: newProfilePic || user?.profilePic || ""
      });
      setEditMode(false);
    } catch (e) {
      console.error("Failed to update profile:", e);
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setNewProfilePic(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  if (error) {
    return (
      <PageLayout eyebrow="Account" title="Your profile" subtitle="Details are stored securely in the database.">
        <div className="profile-container" style={{ minHeight: "auto", padding: 0 }}>
          <div className="profile-card text-center p-8">
            <h2 className="text-nh-danger">Unable to load profile.</h2>
            <p className="text-nh-muted mt-2">No active authenticated session found. Please sign in again.</p>
          </div>
        </div>
      </PageLayout>
    );
  }

  if (!user) {
    return (
      <PageLayout eyebrow="Account" title="Your profile" subtitle="Details are stored securely in the database.">
        <div className="profile-container" style={{ minHeight: "auto", padding: 0 }}>
          <div className="profile-card text-center p-8">
            <h2>Loading...</h2>
          </div>
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout eyebrow="Account" title="Your profile" subtitle="Details are stored securely in the database.">
      <div className="profile-container" style={{ minHeight: "auto", padding: 0 }}>
        <div className="profile-card">
          <div className="profile-header">
            <img src={newProfilePic || user.profilePic || "https://via.placeholder.com/150"} alt="" className="profile-pic" />
            <h2>{user.username}</h2>
            <p className="email">{user.email}</p>
            <p className="tagline">{user.bio}</p>
          </div>

          {editMode && (
            <div className="edit-fields">
              <textarea
                value={newBio}
                onChange={(e) => setNewBio(e.target.value)}
                placeholder="Write something about yourself..."
              />
              <input
                type="text"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="Phone number"
              />
              <input
                type="text"
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                placeholder="Location"
              />
              <div className="upload-section">
                <label htmlFor="profile-pic-upload">Profile photo</label>
                <input id="profile-pic-upload" type="file" accept="image/*" onChange={handleImageUpload} />
              </div>
            </div>
          )}

          <div className="button-group">
            <button type="button" className="edit-btn" onClick={() => setEditMode(!editMode)}>
              {editMode ? "Cancel" : "Edit profile"}
            </button>
            {editMode && (
              <button type="button" className="save-btn" onClick={handleSave}>
                Save changes
              </button>
            )}
          </div>
        </div>
      </div>
    </PageLayout>
  );
};

export default Profile;
