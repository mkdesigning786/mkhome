import { Link } from 'react-router-dom';

// Standard page title row: optional back link, title, subtitle/meta and right-aligned actions.
export default function PageHeader({ title, subtitle, back, meta, children }) {
  return (
    <div className="mk-page-head">
      <div className="min-w-0">
        {back && (
          <Link to={back.to} className="mk-back">
            <i className="bi bi-arrow-left" /> {back.label}
          </Link>
        )}
        <h2>{title}</h2>
        {subtitle && <p className="text-secondary mb-0">{subtitle}</p>}
        {meta}
      </div>
      {children && <div className="mk-page-head-actions">{children}</div>}
    </div>
  );
}
