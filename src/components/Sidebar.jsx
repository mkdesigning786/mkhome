import { NavLink } from "react-router-dom";
const items = [
  ["/","bi-grid-1x2-fill","Overview"],["/homes","bi-house-door","Homes"],
  ["/rooms","bi-door-open","Rooms"],["/devices","bi-cpu","Devices"],
  ["/settings","bi-gear","Settings"]
];
export default function Sidebar() {
 return <aside className="sidebar">
  <div className="sidebar-brand"><div className="brand-logo"><i className="bi bi-house-gear-fill"></i></div><div><strong>MK DESIGNING</strong><small>SMART HOME STUDIO</small></div></div>
  <div className="sidebar-label">PLATFORM</div>
  <nav>{items.map(([path,icon,label]) => <NavLink key={path} to={path} end={path==="/"} className={({isActive})=>`sidebar-link ${isActive?"active":""}`}><i className={`bi ${icon}`}></i><span>{label}</span></NavLink>)}</nav>
  <div className="sidebar-footer"><span className="status-dot"></span>Platform Online</div>
 </aside>;
}