import React, { useState } from 'react'
import {
  ArrowRightLeft,
  Cpu,
  IndianRupee,
  Leaf,
  MemoryStick,
  Monitor,
  Play,
  Square,
  Trash2,
} from 'lucide-react'
import {
  useCloud,
  Title,
  NewVM,
  Panel,
  Metric,
  Meter,
  HostIcon,
  ViewLink,
  Select,
  Badge,
  RowLink,
  VmName,
  TenantSelect,
  Empty,
  SearchBox,
  tenantName,
  sum,
  money,
  time,
  matches,
} from './shared'

const hour = 3600000
export function history(events, at) {
  for (let i = events.length - 1; i >= 0; i--) if (events[i].at <= at) return events[i].usage
  return []
}
function chartPoint(usage, c) {
  return [c.cpuLimit, c.ram].map(
    (limit, i) => (usage.reduce((total, pair) => total + pair[i], 0) / (c.hostCount * limit)) * 100,
  )
}
function Timeline() {
  const { d } = useCloud()
  const [hours, setHours] = useState(24),
    [hover, setHover] = useState(null)
  const start = d.now - hours * hour
  const points = [
    { at: start, usage: history(d.events, start) },
    ...d.events.filter((e) => e.at > start),
    { at: d.now, usage: history(d.events, d.now) },
  ]
  const x = (at) => (100 * (at - start)) / (d.now - start)
  const paths = [0, 1].map((index) =>
    points
      .map((p, i) => (i ? 'H' + x(p.at) + 'V' : 'M0 ') + (100 - chartPoint(p.usage, d.config)[index]))
      .join(' '),
  )
  const when = start + hours * hour * (hover || 0)
  const [cpu, ram] = chartPoint(history(d.events, when), d.config)
  return (
    <Panel
      title="Resource usage"
      extra="timeline"
      action={
        <Select aria-label="Time range" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
          {[1, 6, 12, 24].map((n) => (
            <option value={n} key={n}>
              Last {n}h
            </option>
          ))}
        </Select>
      }
    >
      <div className="legend">
        <span>
          <i />
          vCPU
        </span>
        <span>
          <i />
          RAM
        </span>
      </div>
      <div
        className="graph"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setHover(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)))
        }}
        onPointerLeave={() => setHover(null)}
      >
        {[0, 25, 50, 75, 100].map((n) => (
          <div key={n} className="gridline" style={{ top: 100 - n + '%' }}>
            <span>{n}%</span>
          </div>
        ))}
        <svg
          aria-label="Share of pool capacity allocated over time"
          role="img"
          width="100%"
          height="100%"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          {['#6847ef', '#12b5a0'].map((color, i) => (
            <g key={color}>
              <defs>
                <linearGradient id={'chart' + i} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor={color} stopOpacity=".19" />
                  <stop offset="1" stopColor={color} stopOpacity=".015" />
                </linearGradient>
              </defs>
              <path d={paths[i] + 'V100H0Z'} fill={'url(#chart' + i + ')'} />
              <path
                d={paths[i]}
                stroke={color}
                strokeWidth="2.25"
                vectorEffect="non-scaling-stroke"
                fill="none"
                strokeLinejoin="round"
              />
            </g>
          ))}
        </svg>
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="xtick" style={{ left: i * 25 + '%' }}>
            {i === 4 ? 'Now' : time(start + (i * hours * hour) / 4)}
          </span>
        ))}
        {hover !== null && (
          <div className="cross" style={{ left: hover * 100 + '%' }}>
            <div style={{ [hover > 0.58 ? 'right' : 'left']: 8 }}>
              {time(when)}
              <br />
              vCPU · {Math.round(cpu)}%<br />
              RAM · {Math.round(ram)}%
            </div>
          </div>
        )}
      </div>
    </Panel>
  )
}
function HostList() {
  const { d, open } = useCloud()
  return (
    <Panel title="Physical hosts" action={<ViewLink page="hosts" />} extra="hostlist">
      <div className="hostRow labels">
        <span>Host</span>
        <span>vCPU</span>
        <span>RAM</span>
        <span />
      </div>
      {d.hosts.map((h) => (
        <button className="hostRow" key={h.id} onClick={() => open('host', h)}>
          <span className="inline">
            <HostIcon h={h} />
            <span>
              {h.id}
              <small>{h.online ? h.count + ' running' : 'Powered off'}</small>
            </span>
          </span>
          <span>
            <b>{h.cpu}</b> / {h.cpuLimit}
            <Meter used={h.cpu} limit={h.cpuLimit} />
          </span>
          <span>
            <b>{h.ram}</b> / {h.ramLimit} GB
            <Meter used={h.ram} limit={h.ramLimit} color="teal" />
          </span>
          <span className="endArrow">›</span>
        </button>
      ))}
    </Panel>
  )
}
export function VMButtons({ v, details = true }) {
  const { open, admin, busy } = useCloud()
  const running = v.status === 'Running'
  const actions = running
    ? [['stop', 'Stop', Square], ...(admin ? [['migrate', 'Migrate', ArrowRightLeft]] : [])]
    : [['start', 'Start', Play]]
  if (v.status !== 'Terminated') actions.push(['terminate', 'Terminate', Trash2])
  return (
    <div className="actions vmButtons">
      {v.status !== 'Terminated' &&
        actions.map(([action, label, Icon]) => (
          <button
            disabled={busy}
            key={action}
            className={(details ? 'icon ' : '') + (action === 'terminate' ? 'red' : '')}
            title={label}
            aria-label={label + ' ' + v.name}
            onClick={() => open(action, v)}
          >
            <Icon size={16} />
            {!details && label}
          </button>
        ))}
      {details && <RowLink label={'Inspect ' + v.name} onClick={() => open('details', v)} />}
    </div>
  )
}
export function VMList({ compact = false, host = null }) {
  const { d, admin } = useCloud()
  const [q, setQ] = useState(''),
    [status, setStatus] = useState('Active'),
    [tenant, setTenant] = useState('')
  const rows = d.vms
    .filter((v) => !host || v.host === host)
    .filter((v) => !tenant || v.tenant === tenant)
    .filter(
      (v) => status === 'All' || (status === 'Active' ? v.status !== 'Terminated' : v.status === status),
    )
    .filter((v) => matches(q, v.name, v.image, v.host, tenantName(d, v.tenant)))
    .reverse()
  const vmRows = compact ? rows.slice(0, 5) : rows
  return (
    <section className="panel vmList">
      {compact ? (
        <div className="panelHead">
          <h2>
            Virtual machines <span className="count">{rows.length}</span>
          </h2>
          <ViewLink page="vms" />
        </div>
      ) : (
        <div className="toolbar">
          <SearchBox q={q} setQ={setQ} placeholder="Search virtual machines" />
          <div className="actions">
            {admin && <TenantSelect d={d} value={tenant} onChange={setTenant} all />}
            <Select aria-label="VM status" value={status} onChange={(e) => setStatus(e.target.value)}>
              {['Active', 'Running', 'Stopped', 'Terminated', 'All'].map((x) => (
                <option value={x} key={x}>
                  {x === 'Active' ? 'Running & stopped' : x === 'All' ? 'All states' : x}
                </option>
              ))}
            </Select>
          </div>
        </div>
      )}
      {vmRows.length ? (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Machine</th>
                <th>Status</th>
                {admin && <th>Tenant</th>}
                <th>Host</th>
                <th>vCPU</th>
                <th>RAM</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {vmRows.map((v) => (
                <tr key={v.id}>
                  <td>
                    <VmName v={v} />
                  </td>
                  <td>
                    <Badge value={v.status} />
                  </td>
                  {admin && <td>{tenantName(d, v.tenant)}</td>}
                  <td>{v.host}</td>
                  <td>{v.cpu}</td>
                  <td>{v.ram} GB</td>
                  <td>
                    <VMButtons v={v} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>
          {d.vms.length
            ? 'No machines match these filters.'
            : 'Create your first virtual machine to begin.'}
        </Empty>
      )}
    </section>
  )
}
export function Overview() {
  const { d, admin, go } = useCloud()
  const running = d.vms.filter((v) => v.status === 'Running')
  const stopped = d.vms.filter((v) => v.status === 'Stopped').length
  const cpu = sum(running, 'cpu'),
    ram = sum(running, 'ram')
  const c = d.config,
    cpuMax = c.cpuLimit * c.hostCount,
    ramMax = c.ram * c.hostCount
  return (
    <>
      <Title
        title="Overview"
        sub={
          admin
            ? 'Monitor your cloud resources and virtual machines.'
            : 'Your virtual machines and usage in ' + d.user.name + '.'
        }
      >
        <NewVM />
      </Title>
      <div className="metrics">
        <Metric label="Running VMs" icon={Monitor} value={running.length} tone="blue">
          <span className="dots">
            <i />
            {stopped} stopped
          </span>
          <span className="sep">·</span>
          {running.length + stopped} total
        </Metric>
        <Metric label="vCPU allocated" icon={Cpu} value={cpu} unit={admin ? '/ ' + cpuMax : 'vCPU'}>
          {admin ? (
            <>
              <Meter segments used={cpu} limit={cpuMax} />
              {Math.round((100 * cpu) / cpuMax)}%
            </>
          ) : (
            'Across running VMs'
          )}
        </Metric>
        <Metric
          label="RAM allocated"
          icon={MemoryStick}
          value={ram}
          unit={admin ? '/ ' + ramMax + ' GB' : 'GB'}
          tone="teal"
        >
          {admin ? (
            <>
              <Meter segments used={ram} limit={ramMax} color="teal" />
              {Math.round((100 * ram) / ramMax)}%
            </>
          ) : (
            'Across running VMs'
          )}
        </Metric>
        <Metric
          label="Total charges"
          icon={IndianRupee}
          value={money(sum(d.bills, 'total'))}
          tone="orange"
        >
          {money(sum(d.bills, 'rate'))} / hour{' '}
          <button className="link" onClick={() => go('billing')}>
            Billing →
          </button>
        </Metric>
      </div>
      {admin && (
        <div className="duo">
          <Timeline />
          <HostList />
        </div>
      )}
      <VMList compact />
      {!admin && (
        <section className="panel infoBar">
          Rates apply only while running. Each vCPU costs ₹{c.cpuRate}/hour and each GB of RAM costs{' '}
          {money(c.ramRate)}/hour. All charges are simulated.
        </section>
      )}
    </>
  )
}
export function Machines() {
  return (
    <>
      <Title title="Virtual machines" sub="Inspect a machine or change its running state.">
        <NewVM />
      </Title>
      <VMList />
    </>
  )
}
export function Hosts() {
  const { d, open } = useCloud()
  const c = d.config,
    off = d.hosts.filter((h) => !h.online).length
  const hours = Array.from({ length: 24 }, (_, i) => d.now - (23 - i) * hour)
  const [metric, setMetric] = useState('vCPU')
  const [selected, setSelected] = useState(null)
  return (
    <>
      <Title
        title="Physical hosts"
        sub={c.hostCount + ' servers · ' + c.overcommit + '× CPU overcommit · no RAM overcommit'}
      >
        <button className="primary" onClick={() => open('consolidate')}>
          <Leaf size={16} />
          Consolidate
        </button>
      </Title>
      {!!off && (
        <div className="panel infoBar">
          <Leaf size={17} />
          {off} powered off · estimated saving of {((off * c.idleWatts * 24) / 1000).toFixed(2)} kWh per
          day at current load.
        </div>
      )}
      <div className="hostCards">
        {d.hosts.map((h) => (
          <section key={h.id} className="panel hostCard">
            <div className="split">
              <h2 className="inline">
                <HostIcon h={h} />
                {h.id}
              </h2>
              <Badge value={h.online ? 'Online' : 'Off'} />
            </div>
            <p>
              {h.cores} physical cores · {h.cpuLimit} vCPU · {h.ramLimit} GB RAM
            </p>
            <div className="split">
              <strong>{h.cpu} vCPU used</strong>
              {h.cpuFree} free
            </div>
            <Meter used={h.cpu} limit={h.cpuLimit} />
            <div className="split">
              <strong>{h.ram} GB used</strong>
              {h.ramFree} GB free
            </div>
            <Meter used={h.ram} limit={h.ramLimit} color="teal" />
            <div className="split">
              {h.count} running{' '}
              <button className="link" onClick={() => open('host', h)}>
                Host details →
              </button>
            </div>
          </section>
        ))}
      </div>
      <Panel
        title="Host utilisation"
        extra="heat"
        action={
          <Select
            aria-label="Heatmap metric"
            value={metric}
            onChange={(e) => {
              setMetric(e.target.value)
              setSelected(null)
            }}
          >
            <option>vCPU</option>
            <option>RAM</option>
          </Select>
        }
      >
        <p>Hourly snapshots from the last 24 hours. Select a cell for details.</p>
        <div className="scroll">
          <div className="heatInner">
            {d.hosts.map((h, i) => (
              <div className="heatRow" key={h.id}>
                <strong>{h.id}</strong>
                {hours.map((at, j) => {
                  const pair = history(d.events, at)[i] || [0, 0]
                  const pct = Math.round(
                    100 * (metric === 'vCPU' ? pair[0] / c.cpuLimit : pair[1] / c.ram),
                  )
                  const label = h.id + ' · ' + time(at) + ' · ' + pct + '% ' + metric
                  return (
                    <button
                      key={j}
                      title={label}
                      aria-label={label}
                      onClick={() => setSelected(label)}
                      style={{ background: 'rgba(103,70,238,' + (0.06 + (0.94 * pct) / 100) + ')' }}
                    />
                  )
                })}
              </div>
            ))}
            <div className="heatRow ticks">
              <span />
              {hours.map((at, i) => (
                <span key={i}>{i === 23 ? 'Now' : i % 4 === 0 ? time(at) : ''}</span>
              ))}
            </div>
          </div>
        </div>
        <div className="split">
          <span>{selected || 'All times are local.'}</span>
          <span className="inline">
            0% <i className="gradient" /> 100%
          </span>
        </div>
      </Panel>
    </>
  )
}
