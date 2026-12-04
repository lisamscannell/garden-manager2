import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import PlantList from './pages/PlantList'
import HubSetup from './pages/HubSetup'
import LiveProbe from './pages/LiveProbe'
import PlantDetail from './pages/PlantDetail'
import ProfileList from './pages/ProfileList'
import './houseplants.css'

// Entry point for the Houseplants feature. App.jsx mounts this at /plants/*,
// and every Houseplants page is routed from here (see docs/esplants/UI_ARCHITECTURE.md).

const tab = ({ isActive }) => (isActive ? 'hp-subnav-link active' : 'hp-subnav-link')

function Houseplants() {
  const { pathname } = useLocation()
  // "Plants" covers the list and every plant's own page (/plants/:id)
  const onPlants = !/^\/plants\/(profiles|hubs)/.test(pathname) // /plants/hubs/:id/live counts as Hubs
  return (
    <>
      <nav className="hp-subnav" aria-label="Houseplants">
        {/* A function, not a string: with a string className NavLink adds "active"
            itself whenever the URL starts with /plants, i.e. on every tab */}
        <NavLink to="/plants" className={() => (onPlants ? 'hp-subnav-link active' : 'hp-subnav-link')}>Plants</NavLink>
        <NavLink to="/plants/profiles" className={tab}>Profiles</NavLink>
        <NavLink to="/plants/hubs" className={tab}>Hubs</NavLink>
      </nav>
      <Routes>
        <Route index element={<PlantList />} />
        <Route path="profiles" element={<ProfileList />} />
        <Route path="hubs" element={<HubSetup />} />
        <Route path="hubs/:hubId/live" element={<LiveProbe />} />
        <Route path=":id" element={<PlantDetail />} />
      </Routes>
    </>
  )
}

export default Houseplants
