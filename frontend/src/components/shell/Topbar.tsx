import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { fmtClock } from "../../lib/format";
import { isTypingTarget } from "../../lib/hooks";
import { groupOf, ROUTES, type Route } from "../../lib/routes";
import { cropAvatarFile, initials, setAvatar, type Session } from "../../lib/session";
import { toast } from "../../lib/toast";
import { IconCamera, IconChevronDown, IconGlobe, IconLogout, IconSearch, IconTrash } from "../ui";

/** Breadcrumb, call search, and the signed-in user's menu. */
export function Topbar({ route, session, onWebsite, onLogout }: { route: Route; session: Session; onWebsite: () => void; onLogout: () => void }) {
  const info = ROUTES.find((r) => r.id === route);
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);

  // "/" focuses the search, as in most consoles.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  return (
    <header className="topbar">
      <nav className="crumbs" aria-label="Breadcrumb">
        <span>{groupOf(route)}</span>
        <span className="sep" aria-hidden="true">
          /
        </span>
        <span className="here" aria-current="page">
          {info?.label}
        </span>
      </nav>
      <form
        className="top-search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          const v = q.trim();
          window.location.hash = `/calls${v ? `?q=${encodeURIComponent(v)}` : ""}`;
          input.current?.blur();
        }}
      >
        <IconSearch size={14} />
        <input ref={input} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search calls, agents, categories" aria-label="Search calls" />
        <kbd aria-hidden="true">/</kbd>
      </form>
      <span className="grow" />
      <UserMenu session={session} onWebsite={onWebsite} onLogout={onLogout} />
    </header>
  );
}

function Avatar({ session, lg }: { session: Session; lg?: boolean }) {
  return (
    <span className={`avatar ${lg ? "lg" : ""}`} aria-hidden="true">
      {session.avatar ? <img src={session.avatar} alt="" className="avatar-img" /> : initials(session.name)}
    </span>
  );
}

function UserMenu({ session, onWebsite, onLogout }: { session: Session; onWebsite: () => void; onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    box.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const onPickFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await cropAvatarFile(file);
      setAvatar(dataUrl);
      toast("Profile photo updated");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not load photo", "error");
    }
  };

  return (
    <div className="user" ref={box}>
      <input ref={fileRef} type="file" accept="image/*" className="sr-only" aria-label="Upload profile picture" onChange={onPickFile} />
      <button ref={btn} type="button" className="user-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Avatar session={session} />
        <span className="user-name trunc">{session.name}</span>
        <IconChevronDown size={14} />
      </button>
      {open && (
        <div className="user-menu" role="menu" aria-label="Account">
          <div className="user-menu-h">
            <button
              type="button"
              className="avatar-edit"
              title="Change profile photo"
              aria-label="Change profile photo"
              onClick={() => fileRef.current?.click()}
            >
              <Avatar session={session} lg />
              <span className="avatar-edit-badge" aria-hidden="true">
                <IconCamera size={10} />
              </span>
            </button>
            <div className="min-w-0">
              <div className="trunc user-menu-name">{session.name}</div>
              <div className="ink-3">signed in at {fmtClock(session.since)}</div>
            </div>
          </div>
          <p className="user-menu-note">Demo sign-in: stored locally in this browser. The API stays open (DESIGN.md §23).</p>
          <button type="button" role="menuitem" onClick={() => fileRef.current?.click()}>
            <IconCamera size={14} /> {session.avatar ? "Change profile photo" : "Add profile photo"}
          </button>
          {session.avatar && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setAvatar(null);
                toast("Profile photo removed");
              }}
            >
              <IconTrash size={14} /> Remove photo
            </button>
          )}
          <button type="button" role="menuitem" onClick={onWebsite}>
            <IconGlobe size={14} /> Website
          </button>
          <button type="button" role="menuitem" className="danger" onClick={onLogout}>
            <IconLogout size={14} /> Log out
          </button>
        </div>
      )}
    </div>
  );
}
