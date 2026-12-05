import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { BrandMark, Button, IconArrowRight, IconCamera, IconTrash } from "../components/ui";
import { PixelScene } from "../landing/PixelScene";
import { cropAvatarFile, initials } from "../lib/session";
import { toast } from "../lib/toast";

/**
 * Demo sign-in in front of the console. It asks for a display name (and optional
 * local profile photo): nothing here is checked as credentials (DESIGN.md §23).
 */
export function SignIn({ onSignIn, onBack }: { onSignIn: (name: string, avatar?: string) => void; onBack: () => void }) {
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = name.trim();
    if (!v) {
      setError("Enter the name to show in the console.");
      input.current?.focus();
      return;
    }
    onSignIn(v, avatar);
  };

  const pickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setAvatar(await cropAvatarFile(file));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not read photo", "error");
    }
  };

  return (
    <div className="signin">
      <PixelScene variant="hero" className="signin-art">
        <div className="signin-art-in">
          <a className="signin-brand" href="#/">
            <span className="brand-mark">
              <BrandMark size={30} />
            </span>
            Voice Guard
          </a>
          <div className="signin-art-copy">
            <h2>The operator console</h2>
            <p>Live verdicts, call traces, agent breakers, the audit ledger and the policy, in one place.</p>
          </div>
        </div>
      </PixelScene>

      <main className="signin-main" id="main">
        <form className="signin-form" onSubmit={submit} noValidate aria-describedby="signin-note">
          <a className="signin-brand mobile-only" href="#/">
            <span className="brand-mark">
              <BrandMark size={30} />
            </span>
            Voice Guard
          </a>
          <h1>Log in</h1>
          <p className="signin-lede">Sign in to open the Voice Guard console.</p>

          <div className="signin-photo">
            <input ref={fileRef} type="file" accept="image/*" className="sr-only" aria-label="Upload profile photo" onChange={pickPhoto} />
            <button type="button" className="avatar-edit" onClick={() => fileRef.current?.click()} aria-label={avatar ? "Change profile photo" : "Add profile photo"}>
              <span className="avatar lg" aria-hidden="true">
                {avatar ? <img src={avatar} alt="" className="avatar-img" /> : name.trim() ? initials(name) : "?"}
              </span>
              <span className="avatar-edit-badge" aria-hidden="true">
                <IconCamera size={10} />
              </span>
            </button>
            <div className="stack g-1">
              <button type="button" className="link-btn t-12" onClick={() => fileRef.current?.click()}>
                {avatar ? "Change profile photo" : "Add profile photo (optional)"}
              </button>
              {avatar && (
                <button type="button" className="link-btn t-11 ink-3 row g-1" onClick={() => setAvatar(undefined)}>
                  <IconTrash size={11} /> Remove
                </button>
              )}
            </div>
          </div>

          <label className="field">
            <span className="field-label">
              <span>Your name</span>
            </span>
            <input
              ref={input}
              className={`input signin-input ${error ? "is-invalid" : ""}`}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              autoComplete="name"
              maxLength={40}
              placeholder="e.g. Priya Shah"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "signin-err" : undefined}
            />
            {error && (
              <span className="field-error" id="signin-err" role="alert">
                {error}
              </span>
            )}
          </label>

          <Button variant="primary" type="submit" className="signin-submit">
            Log in <IconArrowRight size={14} />
          </Button>

          <p className="signin-note" id="signin-note">
            <b>Demo sign-in.</b> Sets your display name and optional photo in this browser only. The API itself is open (DESIGN.md §23).
          </p>

          <button type="button" className="link-btn signin-back" onClick={onBack}>
            ← Back to the website
          </button>
        </form>
      </main>
    </div>
  );
}
