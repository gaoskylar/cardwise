import { useState, useEffect } from "react";
import { BrowserRouter, Routes, Route, NavLink } from "react-router-dom";
import { CreditCard, LayoutDashboard, Search, Calendar, Gift, Sun, Moon } from "lucide-react";
import Dashboard from "./pages/Dashboard";
import Cards from "./pages/Cards";
import BestCard from "./pages/BestCard";
import Benefits from "./pages/Benefits";
import PaymentCalendar from "./pages/PaymentCalendar";
import { SettingsProvider } from "./context/SettingsContext";
import "./App.css";

function App() {
  const [dark, setDark] = useState(() => localStorage.getItem("cardwise-theme") !== "light");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    localStorage.setItem("cardwise-theme", dark ? "dark" : "light");
  }, [dark]);

  return (
    <SettingsProvider>
    <BrowserRouter>
      <div className="app">
        <nav className="sidebar">
          <div className="logo">
            <CreditCard size={28} />
            <span>CardWise</span>
            <button
              onClick={() => setDark((d) => !d)}
              style={{ marginLeft: "auto", background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: 4, borderRadius: 6, display: "flex" }}
              title={dark ? "Switch to light mode" : "Switch to dark mode"}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
          <ul>
            <li>
              <NavLink to="/" end>
                <LayoutDashboard size={20} />
                Dashboard
              </NavLink>
            </li>
            <li>
              <NavLink to="/cards">
                <CreditCard size={20} />
                My Cards
              </NavLink>
            </li>
            <li>
              <NavLink to="/benefits">
                <Gift size={20} />
                Benefits
              </NavLink>
            </li>
            <li>
              <NavLink to="/best-card">
                <Search size={20} />
                Best Card
              </NavLink>
            </li>
            <li>
              <NavLink to="/calendar">
                <Calendar size={20} />
                Payments
              </NavLink>
            </li>
          </ul>
        </nav>
        <main className="content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/cards" element={<Cards />} />
            <Route path="/benefits" element={<Benefits />} />
            <Route path="/best-card" element={<BestCard />} />
            <Route path="/calendar" element={<PaymentCalendar />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
    </SettingsProvider>
  );
}

export default App;
