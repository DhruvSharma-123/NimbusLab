import React, { useState } from 'react'
import { ArrowRight, ArrowUpRight, GraduationCap, ShieldCheck, KeyRound, UserRound } from 'lucide-react'
import { Brand, Err, Loading, api } from './shared'

function Rack() {
  return (
    <svg
      role="img"
      aria-label="Three cloud server layers"
      className="rack"
      viewBox="0 0 480 330"
      fill="none"
    >
      <defs>
        <linearGradient id="face">
          <stop stopColor="#ebe8ff" />
          <stop offset="1" stopColor="#ab9af9" />
        </linearGradient>
        <linearGradient id="side">
          <stop stopColor="#8f7fff" />
          <stop offset="1" stopColor="#4930c5" />
        </linearGradient>
        <linearGradient id="top" x2=".9" y2=".95">
          <stop stopColor="white" />
          <stop offset="1" stopColor="#dcd9ff" />
        </linearGradient>
        <pattern id="grid" width="64" height="32" patternUnits="userSpaceOnUse">
          <path d="M0 16 32 0 64 16 32 32Z" stroke="#cdc7ff" strokeWidth=".7" opacity=".3" />
        </pattern>
      </defs>
      <path fill="url(#grid)" d="M0 0H480V330H0Z" />
      <g stroke="#d5cdff" strokeWidth="1.5">
        <path
          d="M227 151 67 230 21 207m235-45 162 81 43-22M225 144 62 62 20 83m201 65 176-88 52 26"
          strokeDasharray="5 4"
        />
        {[
          [21, 207],
          [461, 221],
          [20, 83],
          [449, 86],
        ].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="4" fill="#fff" />
        ))}
      </g>
      {[130, 72, 14].map((offset, i) => (
        <g transform={'translate(0 ' + offset + ')'} key={offset}>
          <path d="M100 84v31q0 6 7 10l123 62q10 4 20 0l123-62q7-4 7-10V84L240 135Z" fill="url(#face)" />
          <path d="M240 189q5 0 10-2l123-62q7-4 7-10V84l-140 61Z" fill="url(#side)" />
          <path
            d="M107 74 230 13q10-5 20 0l123 61q14 7 0 14l-123 62q-10 5-20 0L107 88q-14-7 0-14Z"
            stroke="#fff"
            strokeWidth="2"
            fill={i === 2 ? 'url(#top)' : '#beb2ff'}
          />
          <path d="m123 111 47 23m12 6 5 2" stroke="#6d52db" strokeWidth="6" strokeLinecap="round" />
          {[0, 1, 2].map((n) => (
            <circle key={n} cx={350 - n * 15} cy={115 + n * 7.5} r="4" fill={n ? '#e8e4ff' : '#43ffe2'} />
          ))}
        </g>
      ))}
      <g
        transform="translate(174 73) scale(3.3 1.65)"
        stroke="#6645ed"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="m8 14 12-6 12 6-12 6z" fill="#6645ed" />
        <path d="m8 20 12 6 12-6M8 26l12 6 12-6" />
      </g>
    </svg>
  )
}

export default function Login({ info, login, connection }) {
  const [error, setError] = useState(''),
    [pending, setPending] = useState(false)
  async function enter(path, body) {
    setPending(true)
    setError('')
    try {
      login((await api(path, 'POST', body)).token)
    } catch (e) {
      setError(e.message)
    } finally {
      setPending(false)
    }
  }
  return (
    <main className="login">
      <aside>
        <Brand />
        <div className="art">
          <Rack />
          <h1>
            Your cloud lab,
            <br />
            in one place.
          </h1>
          <p>Launch virtual machines, move workloads between hosts and track usage as you go.</p>
        </div>
        <small>ABES Engineering College &nbsp; / &nbsp; Ghaziabad</small>
      </aside>
      <section>
        <div className="loginInner">
          <div className="mobileBrand">
            <Brand />
          </div>
          <h1>Sign in to NimbusLab</h1>
          <p>Use the login assigned by your lab administrator.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              enter('/api/login', Object.fromEntries(new FormData(e.target)))
            }}
          >
            <label>
              Login ID
              <div className="inputIcon">
                <UserRound size={17} />
                <input name="id" required placeholder="Enter login ID" autoComplete="username" />
              </div>
            </label>
            <label>
              Password
              <div className="inputIcon">
                <KeyRound size={17} />
                <input
                  name="password"
                  type="password"
                  required
                  placeholder="Enter password"
                  autoComplete="current-password"
                />
              </div>
            </label>
            <button type="submit" className="primary wide" disabled={pending}>
              {pending ? (
                <Loading />
              ) : (
                <>
                  Sign in
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          </form>
          <Err message={connection || error} />
          {connection && (
            <button className="wide" onClick={() => location.reload()}>
              Reconnect
            </button>
          )}
          {!info && !connection && (
            <p className="muted">
              <Loading /> Connecting to your lab…
            </p>
          )}
          {info?.demo && (
            <>
              <div className="divider">Local demo</div>
              <div className="demoBtns">
                <button disabled={pending} onClick={() => enter('/api/demo', { id: 'admin' })}>
                  <ShieldCheck size={17} />
                  Administrator
                  <ArrowUpRight size={14} />
                </button>
                <button disabled={pending} onClick={() => enter('/api/demo', { id: 'aiml' })}>
                  <GraduationCap size={18} />
                  Student
                  <ArrowUpRight size={14} />
                </button>
              </div>
              <p className="fine">Choose a demo role to explore sample data without a password.</p>
            </>
          )}
        </div>
      </section>
    </main>
  )
}
