import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { HomeAccessProvider } from './context/HomeAccessContext';
import { ToastProvider } from './context/ToastContext';
import './styles/global.css';
import './styles/layout.css';
import './styles/homes.css';
import './styles/home-details.css';
import './styles/device-control.css';
import './styles/dashboard.css';
import './styles/depth.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <AuthProvider>
        <HomeAccessProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </HomeAccessProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
