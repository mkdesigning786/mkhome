import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
export default function Layout({children}) { return <div className="app-layout"><Sidebar /><main className="main-content"><Topbar /><div className="page-content">{children}</div></main></div>; }