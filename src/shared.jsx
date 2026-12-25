import React, { createContext, useContext, useEffect, useRef } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  LoaderCircle,
  Plus,
  Search,
  X,
  Monitor,
  Server,
  Box,
} from 'lucide-react'
export const Cloud = createContext(null)
export const useCloud = () => useContext(Cloud)
export const API = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
export async function api(path, method = 'GET', body) {
  const token = sessionStorage.getItem('nimbus-token')
  const headers = {}
  if (token) headers.Authorization = 'Bearer ' + token
  if (body) headers['Content-Type'] = 'application/json'
  const response = await fetch(API + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(90000),
  })
  const result = await response.json().catch(() => null)
  if (response.status === 401 && token === sessionStorage.getItem('nimbus-token'))
    window.dispatchEvent(new Event('session-expired'))
  if (!response.ok || !result)
    throw new Error(result?.error || 'Cannot reach the API. Check the server and try again.')
  return result
}
export const money = (n) =>
  '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const time = (n, seconds = false) =>
  new Date(n).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    ...(seconds ? { second: '2-digit' } : {}),
  })
export const date = (n) =>
  new Date(n).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' · ' + time(n, true)
export const duration = (n) =>
  Math.floor(n / 3600000) + 'h ' + Math.floor((n / 60000) % 60) + 'm ' + Math.floor((n / 1000) % 60) + 's'
export const sum = (arr, key) => arr.reduce((total, i) => total + i[key], 0)
export const initials = (name) =>
  name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
export const tenantName = (d, id) => d.tenants.find((t) => t.id === id)?.name || id
export const matches = (q, ...values) => values.join(' ').toLowerCase().includes(q.toLowerCase().trim())
export function Brand() {
  return (
    <div className="brand">
      <img width="34" height="34" alt="" src="/mark.svg" />
      NimbusLab
    </div>
  )
}
export function Loading() {
  return <LoaderCircle className="spin" size={17} />
}
export function Err({ message }) {
  return message ? (
    <div role="alert" className="error">
      <CircleAlert size={17} />
      {message}
    </div>
  ) : null
}
export function Empty({ children }) {
  return (
    <div className="empty">
      <Box size={25} />
      {children}
    </div>
  )
}
export function Badge({ value }) {
  return (
    <span className={'badge ' + value.toLowerCase().replaceAll(' ', '-')}>
      <i />
      {value}
    </span>
  )
}
export function SearchBox({ q, setQ, placeholder = 'Search' }) {
  return (
    <div className="search">
      <Search size={16} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {q && (
        <button aria-label="Clear search" className="icon" onClick={() => setQ('')}>
          <X size={14} />
        </button>
      )}
    </div>
  )
}
export function Select({ children, ...props }) {
  return (
    <div className="select">
      <select {...props}>{children}</select>
      <ChevronDown size={15} />
    </div>
  )
}
export function TenantSelect({ d, value, onChange, all = false }) {
  return (
    <Select aria-label="Tenant" value={value} onChange={(e) => onChange(e.target.value)}>
      {all && <option value="">All tenants</option>}
      {d.tenants.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name}
        </option>
      ))}
    </Select>
  )
}
export function NewVM() {
  const { open } = useCloud()
  return (
    <button className="primary" onClick={() => open('create')}>
      <Plus size={18} />
      Create VM
    </button>
  )
}
export function Title({ title, sub, children }) {
  return (
    <div className="title">
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      <div className="actions">{children}</div>
    </div>
  )
}
export function ViewLink({ page, text = 'View all' }) {
  const { go } = useCloud()
  return (
    <button className="link" onClick={() => go(page)}>
      {text}
      <ArrowRight size={15} />
    </button>
  )
}
export function Panel({ title, children, action, extra = '' }) {
  return (
    <section className={'panel ' + extra}>
      <div className="panelHead">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}
export function Metric({ icon: Icon, label, value, unit, tone = 'purple', children }) {
  return (
    <section className={'panel metric ' + tone}>
      <div className="metricHead">
        <span className="metricIcon">
          <Icon size={18} />
        </span>
        {label}
      </div>
      <div className="value">
        {value}
        <span>{unit}</span>
      </div>
      <div className="note">{children}</div>
    </section>
  )
}
export function Meter({ used, limit, color = 'purple', segments = false }) {
  const pct = (used / limit) * 100
  return (
    <div title={Math.round(pct) + '% used'} className={'meter ' + color + (segments ? ' segments' : '')}>
      <div style={{ width: pct + '%' }} />
    </div>
  )
}
export function HostIcon({ h }) {
  return (
    <div className="hostIcon">
      <Server size={20} />
      <i className={h.online ? 'greenDot' : ''} />
    </div>
  )
}
export function VmName({ v }) {
  const { open } = useCloud()
  return (
    <button className="vmName" onClick={() => open('details', v)}>
      <span className={'os os' + v.image.split(' ')[0]}>
        <Monitor size={17} />
      </span>
      <span>
        {v.name}
        <small>{v.image}</small>
      </span>
    </button>
  )
}
export function Modal({ title, subtitle, children }) {
  const { close, busy } = useCloud()
  const ref = useRef(null)
  useEffect(() => {
    const dlg = ref.current
    dlg.showModal()
    return () => dlg.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close()
      }}
    >
      <div className="dialogInner">
        <div className="dialogTitle">
          <div>
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
          <button className="icon" aria-label="Close dialog" disabled={busy} onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Submit({ text, danger = false, disabled = false }) {
  const { close, busy, formError } = useCloud()
  return (
    <>
      <Err message={formError} />
      <footer>
        <button type="button" disabled={busy} onClick={close}>
          Cancel
        </button>
        <button className={danger ? 'danger' : 'primary'} disabled={busy || disabled} type="submit">
          {busy ? <Loading /> : danger ? null : <Check size={16} />}
          {text}
        </button>
      </footer>
    </>
  )
}
export function Specs({ items }) {
  return (
    <dl className="specs">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}
export function RowLink({ onClick, label }) {
  return (
    <button aria-label={label} className="icon" onClick={onClick}>
      <ChevronRight size={17} />
    </button>
  )
}
