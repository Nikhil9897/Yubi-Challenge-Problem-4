import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  soft,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  soft?: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div className="grow">
        {eyebrow && <div className="page-eyebrow">{eyebrow}</div>}
        <h1>
          {title}
          {soft && (
            <>
              {" "}
              <span className="soft">{soft}</span>
            </>
          )}
        </h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </header>
  );
}
