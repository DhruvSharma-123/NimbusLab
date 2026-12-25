import React, { useState, useEffect, useRef, useCallback } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Activity,
  Building2,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Layers3,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  RefreshCw,
  Server,
  SlidersHorizontal,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import './style.css'
import { Cloud, Brand, api, API, Loading, Err, initials } from './shared'
import { Overview, Hosts, Machines } from './Overview'
import { Tenants, Billing, Events, Scaling } from './Management'
import Login from './Login'
import Dialogs from './Dialogs'

const links = {
  overview: ['Overview', LayoutDashboard, Overview],
  vms: ['Virtual machines', Monitor, Machines],
  hosts: ['Physical hosts', Server, Hosts, true],
  scaling: ['Auto-scaling', Layers3, Scaling, true],
  tenants: ['Tenants', Users, Tenants, true],
  billing: ['Billing', Wallet, Billing],
  log: ['Event log', Activity, Events],
}

function App() {
  const [info, setInfo] = useState(null),
    [d, setData] = useState(null)
  const [signed, setSigned] = useState(!!sessionStorage.getItem('nimbus-token'))
  const [page, setPage] = useState(location.hash.slice(1) || 'overview')
  const [connection, setConnection] = useState(''),
    [modal, setModal] = useState(null)
  const [menu, setMenu] = useState(false),
    [busy, setBusy] = useState(false),
    [sync, setSync] = useState(false)
  const [formError, setFormError] = useState(''),
    [toast, setToast] = useState(null)
  const current = useRef(0),
    timer = useRef()
  const notify = useCallback((message, bad = false) => {
    clearTimeout(timer.current)
    setToast({ message, bad })
    timer.current = setTimeout(() => setToast(null), 5200)
  }, [])
  const logout = useCallback(() => {
    current.current++
    sessionStorage.removeItem('nimbus-token')
    setSigned(false)
    setData(null)
    setModal(null)
    setConnection('')
    setMenu(false)
    setToast(null)
    location.hash = 'overview'
  }, [])
  function login(token) {
    sessionStorage.setItem('nimbus-token', token)
    setSigned(true)
    setConnection('')
  }
  const refresh = useCallback(async (manual = false) => {
    const request = ++current.current
    if (manual) setSync(true)
    try {
      const state = await api('/api/state')
      if (request === current.current) {
        setData(state)
        setConnection('')
      }
    } catch (e) {
      if (request === current.current) setConnection('Unable to refresh. ' + e.message)
    } finally {
      if (manual) setSync(false)
    }
  }, [])
  useEffect(() => {
    const change = () => {
      setPage(location.hash.slice(1) || 'overview')
      setMenu(false)
      setModal(null)
      window.scrollTo(0, 0)
    }
    addEventListener('hashchange', change)
    addEventListener('session-expired', logout)
    api('/api/info')
      .then(setInfo)
      .catch(() => setConnection('Cannot reach the API. Check your connection and try again.'))
    return () => {
      removeEventListener('hashchange', change)
      removeEventListener('session-expired', logout)
    }
  }, [logout])
  useEffect(() => {
    if (!signed || busy) return
    refresh()
    const tick = setInterval(() => {
      if (!document.hidden && !busy) refresh()
    }, 10000)
    return () => clearInterval(tick)
  }, [signed, refresh, busy])
  function go(name) {
    location.hash = name
    setMenu(false)
  }
  function open(kind, item = null) {
    setFormError('')
    setModal({ kind, item })
  }
  const close = () => {
    setModal(null)
    setFormError('')
  }
  async function mutate(url, method, body, success) {
    if (busy) return
    const session = sessionStorage.getItem('nimbus-token')
    setBusy(true)
    setFormError('')
    try {
      const result = await api(url, method, body)
      if (sessionStorage.getItem('nimbus-token') === session) {
        close()
        notify(typeof success === 'function' ? success(result) : success)
      }
    } catch (e) {
      if (modal) setFormError(e.message)
      else notify(e.message, true)
    } finally {
      setBusy(false)
    }
  }
  if (!signed) return <Login info={info} login={login} connection={connection} />
  if (!d)
    return (
      <div className="loading">
        <Brand />
        {connection ? (
          <>
            <Err message={connection} />
            <button onClick={() => refresh(true)}>Retry</button>
            <button onClick={logout}>Sign out</button>
          </>
        ) : (
          <Loading />
        )}
      </div>
    )
  const admin = d.user.role === 'admin'
  const active = Object.hasOwn(links, page) && (!links[page][3] || admin) ? page : 'overview'
  const Page = links[active][2]
  const link = (id) => {
    const [name, Icon, , restricted] = links[id]
    if (restricted && !admin) return null
    return (
      <a
        key={id}
        href={'#' + id}
        className={active === id ? 'selected' : ''}
        onClick={() => setMenu(false)}
      >
        <Icon size={18} />
        {name}
      </a>
    )
  }
  return (
    <Cloud.Provider value={{ d, admin, mutate, busy, go, open, close, modal, formError }}>
      <div className="shell">
        {menu && (
          <button className="shade" aria-label="Close navigation" onClick={() => setMenu(false)} />
        )}
        <aside className={'sidebar ' + (menu ? 'show' : '')}>
          <div className="brandLine">
            <Brand />
            <button aria-label="Close navigation" className="icon mobile" onClick={() => setMenu(false)}>
              <X size={20} />
            </button>
          </div>
          <nav>
            <h4>Workspace</h4>
            {['overview', 'vms', 'hosts', 'scaling'].map(link)}
            <h4>Management</h4>
            {['tenants', 'billing', 'log'].map(link)}
          </nav>
          <div className="sideFoot">
            {admin && (
              <div className="policy">
                <label>
                  <span className="inline">
                    <SlidersHorizontal size={15} />
                    Placement policy
                  </span>
                  <div className="select">
                    <select
                      aria-label="Placement policy"
                      value={d.policy}
                      disabled={busy}
                      onChange={(e) =>
                        mutate(
                          '/api/policy',
                          'PATCH',
                          { policy: e.target.value },
                          (r) => 'Placement set to ' + r.policy + '.',
                        )
                      }
                    >
                      {d.config.policies.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                    <ChevronDown size={14} />
                  </div>
                </label>
              </div>
            )}
            <div className="profile">
              <div className="avatar">{initials(d.user.name)}</div>
              <div>
                {d.user.name}
                <small>{admin ? 'Administrator' : 'Tenant'}</small>
              </div>
              <button aria-label="Sign out" title="Sign out" className="icon" onClick={logout}>
                <LogOut size={17} />
              </button>
            </div>
          </div>
        </aside>
        <div className="workspace">
          <header>
            <div className="inline">
              <button aria-label="Open navigation" className="icon mobile" onClick={() => setMenu(true)}>
                <Menu size={22} />
              </button>
              <Building2 className="desktop" size={18} />
              <span className="college">ABES Engineering College</span>
              <span className="slash">/</span>
              <span className="desktop">Cloud console</span>
            </div>
            <div className="inline">
              <a className="status" href={API + '/health'} target="_blank" rel="noreferrer">
                <i className={connection ? 'badDot' : 'greenDot'} />
                {connection ? 'Offline' : 'API online'}
              </a>
              <button aria-label="Refresh" title="Refresh" className="icon" onClick={() => refresh(true)}>
                <RefreshCw className={sync ? 'spin' : ''} size={17} />
              </button>
            </div>
          </header>
          <main className="content">
            <Err message={connection} />
            <Page />
            <div className="disclaimer">
              {info?.demo ? 'Local demo · Sample data' : 'Cloud lab'}
              <span>·</span>Simulated infrastructure and charges
            </div>
          </main>
        </div>
      </div>
      <Dialogs key={modal?.kind} />
      {toast && !modal && (
        <div role="status" className="toast">
          {toast.bad ? <CircleAlert size={18} /> : <CheckCircle2 size={18} />} {toast.message}
          <button className="icon" aria-label="Dismiss" onClick={() => setToast(null)}>
            <X size={16} />
          </button>
        </div>
      )}
    </Cloud.Provider>
  )
}
createRoot(document.getElementById('root')).render(<App />)
