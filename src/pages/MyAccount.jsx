import { useRef, useState } from "react";
import { Camera, LockKeyhole } from "lucide-react";
import { useAuth } from "../contexts/AuthContext.jsx";
import { apiConfig } from "../services/apiClient.js";
import Avatar from "../components/ui/Avatar.jsx";
import {
  PageHeading,
  Field,
  Notice,
  ActionForm,
} from "../components/ui/Common.jsx";

async function thumbnail(file) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  )
    throw new Error("Choose a JPEG, PNG or WebP file up to 5 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    const context = canvas.getContext("2d");
    context.fillStyle = "#f3effb";
    context.fillRect(0, 0, 192, 192);
    const size = Math.min(bitmap.width, bitmap.height);
    context.drawImage(
      bitmap,
      (bitmap.width - size) / 2,
      (bitmap.height - size) / 2,
      size,
      size,
      0,
      0,
      192,
      192,
    );
    return canvas.toDataURL("image/jpeg", 0.86);
  } finally {
    bitmap.close();
  }
}

const roles = {
  customer: "Customer",
  helper: "Helper Tailor",
  senior: "Senior Tailor / Admin",
};
export default function MyAccount() {
  const { account, updateProfile, updatePassword } = useAuth();
  const [email, setEmail] = useState(account.email);
  const [photo, setPhoto] = useState(account.avatar);
  const [processing, setProcessing] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const picker = useRef(null);
  const changingEmail = email.trim().toLowerCase() !== account.email;
  async function choosePhoto(e) {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    setProcessing(true);
    setPhotoError("");
    try {
      setPhoto(await thumbnail(file));
    } catch (error) {
      setPhotoError(
        error.name === "Error"
          ? error.message
          : "This image could not be opened. Please choose another.",
      );
    } finally {
      setProcessing(false);
    }
  }
  return (
    <div className={account.role === "customer" ? "page-container" : ""}>
      <PageHeading
        title="My Account"
        eyebrow={roles[account.role].toUpperCase()}
        description="Manage your photo, contact details and sign-in information."
      />
      <div className="account-grid">
        <section className="panel">
          <h2>Personal Details</h2>
          <ActionForm
            label="Save Profile"
            onSubmit={async (values) => {
              if (processing)
                throw new Error(
                  "Please wait for your photo to finish loading.",
                );
              await updateProfile({
                ...values,
                ...(photo !== account.avatar ? { avatar: photo } : {}),
              });
              setEmail(email.trim().toLowerCase());
            }}
          >
            <div className="profile-picture">
              <Avatar account={{ ...account, avatar: photo }} />
              <div>
                <div className="photo-actions">
                  <input
                    hidden
                    ref={picker}
                    type="file"
                    aria-label="Profile Photo"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={choosePhoto}
                  />
                  <button
                    className="button small secondary"
                    type="button"
                    disabled={processing}
                    onClick={() => picker.current.click()}
                  >
                    <Camera size={17} />
                    {processing
                      ? "Loading…"
                      : photo
                        ? "Change Photo"
                        : "Add Photo"}
                  </button>
                  {photo && (
                    <button
                      type="button"
                      className="text-link"
                      disabled={processing}
                      onClick={() => {
                        setPhoto(null);
                        setPhotoError("");
                      }}
                    >
                      Remove Photo
                    </button>
                  )}
                </div>
                <small>JPEG, PNG or WebP up to 5 MB</small>
              </div>
            </div>
            {photoError && <Notice error>{photoError}</Notice>}
            <Field
              label="Full Name"
              name="name"
              autoComplete="name"
              defaultValue={account.name}
              maxLength={150}
              required
            />
            <Field
              label="Phone"
              type="tel"
              name="phone"
              autoComplete="tel"
              defaultValue={account.phone}
              maxLength={40}
            />
            <Field
              label="Sign-in Email"
              type="email"
              name="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={254}
              required
            />
            {changingEmail && (
              <Field
                label="Current Password To Change Email"
                type="password"
                name="currentPassword"
                autoComplete="current-password"
                required
              />
            )}
          </ActionForm>
        </section>
        <section className="panel">
          <h2>
            <LockKeyhole size={21} aria-hidden /> Change Password
          </h2>
          <p className="muted">
            {apiConfig.useMock
              ? "This demo saves account details in your browser. Use a fictional password."
              : "Changing your password signs you out on other devices."}
          </p>
          <ActionForm
            label="Update Password"
            onSubmit={async (
              { currentPassword, newPassword, confirmPassword },
              form,
            ) => {
              if (newPassword !== confirmPassword)
                throw new Error("The new passwords do not match.");
              await updatePassword({ currentPassword, newPassword });
              form.reset();
            }}
          >
            <Field
              label="Current Password"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              maxLength={128}
              required
            />
            <Field
              label="New Password"
              name="newPassword"
              type="password"
              placeholder="At least 8 characters"
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              required
            />
            <Field
              label="Confirm New Password"
              name="confirmPassword"
              type="password"
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              required
            />
          </ActionForm>
        </section>
      </div>
    </div>
  );
}
