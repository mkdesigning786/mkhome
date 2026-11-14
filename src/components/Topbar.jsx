import { useNavigate } from "react-router-dom";
import { apiRequest } from "../api/api";
export default function Topbar() {
 const navigate = useNavigate();
 async function logout(){ try { await apiRequest("/auth/logout.php",{method:"POST"}); } finally { navigate("/login"); } }
 return <header className="topbar"><div><p className="topbar-eyebrow">ADMIN CONSOLE</p><h4>Smart Home Platform</h4></div>
 <div className="topbar-actions"><button className="icon-button"><i className="bi bi-bell"></i></button><button className="profile-button" onClick={logout}><span className="profile-avatar">MK</span><span>Logout</span><i className="bi bi-box-arrow-right"></i></button></div></header>;
}