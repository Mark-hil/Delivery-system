import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useUI } from "@/context/UIContext";
import { uploadProfilePhoto } from "@/services/mockApi";

interface AvatarProps {
  name: string;
  photoUrl?: string | null;
  size?: number;
}

export const ProfileAvatar: React.FC<AvatarProps> = ({ name, photoUrl, size = 44 }) => {
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [photoUrl]);

  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "SS";

  return (
    <span
      className="profile-avatar"
      style={{ width: size, height: size, fontSize: Math.max(13, size * 0.31) }}
      aria-label={name ? `${name} profile` : "Account profile"}
    >
      {photoUrl && !imageFailed ? (
        <img src={photoUrl} alt="" className="profile-avatar-image" onError={() => setImageFailed(true)} />
      ) : (
        initials
      )}
    </span>
  );
};

async function createAvatarDataUri(file: File): Promise<string> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      try {
        const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas context unavailable.");
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL("image/jpeg", 0.84);
      } finally {
        bitmap.close();
      }
    } catch {
      // Fall back to FileReader below
    }
  }

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("This browser could not read the selected image."));
    reader.readAsDataURL(file);
  });
}

export const ProfilePhotoEditor: React.FC<{
  name: string;
  photoUrl?: string | null;
  subtitle?: string;
}> = ({ name, photoUrl, subtitle = "Add a clear photo so people can recognise your account." }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const { updateProfilePhoto } = useAuth();
  const { toast } = useUI();
  const [uploading, setUploading] = useState(false);
  const [savedOffline, setSavedOffline] = useState(false);

  const choosePhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast("Choose a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast("Choose an image smaller than 8 MB.");
      return;
    }

    setUploading(true);
    try {
      const imageData = await createAvatarDataUri(file);
      const uploadedUrl = await uploadProfilePhoto(imageData);
      const synced = await updateProfilePhoto(uploadedUrl);
      setSavedOffline(!synced);
      toast(
        synced
          ? "Profile photo updated."
          : "Profile photo saved on this device. Connect to sync with the server."
      );
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not update your profile photo.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="profile-photo-editor">
      <div className="profile-photo-preview">
        <ProfileAvatar name={name} photoUrl={photoUrl} size={96} />
        <button
          type="button"
          className="profile-photo-camera"
          aria-label="Choose a profile photo"
          title="Choose a profile photo"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7h3l1.5-2h7L17 7h3v12H4z" />
            <circle cx="12" cy="13" r="3.5" />
          </svg>
        </button>
      </div>
      <div className="profile-photo-copy">
        <strong>{name || "Your profile"}</strong>
        <span className="muted">{subtitle}</span>
        <div className="profile-photo-actions">
          <button
            type="button"
            className="profile-photo-button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? "Uploading…" : photoUrl ? "Change photo" : "Upload photo"}
          </button>
        </div>
        {savedOffline && (
          <span className="profile-photo-note">Saved locally; upload again online to sync across devices.</span>
        )}
      </div>
      <input
        ref={inputRef}
        id="profile-photo-upload"
        name="profilePhoto"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="visually-hidden"
        aria-label="Upload profile photo"
        onChange={choosePhoto}
      />
    </div>
  );
};
