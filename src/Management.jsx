import React, { useState } from 'react'
import { Activity, Clock3, Download, IndianRupee, Plus, UserPlus, Wallet } from 'lucide-react'
import {
  useCloud,
  Title,
  Panel,
  Metric,
  Badge,
  Select,
  TenantSelect,
  Empty,
  SearchBox,
  tenantName,
  sum,
  money,
  time,
  date,
  duration,
  matches,
  initials,
  RowLink,
} from './shared'

export function Billing() {
  const { d, admin, open } = useCloud()
  const [tenant, setTenant] = useState('')
  const bills = d.bills.filter((b) => !tenant || b.tenant === tenant)
  const items = bills.flatMap((b) => b.lines.map((line) => ({ ...line, tenant: b.tenant }))).reverse()
  function download() {
    const lines = [
      ['Tenant', 'VM name', 'Running seconds', 'vCPU INR', 'RAM INR', 'Total INR'],
      ...items.map((v) => [
        v.tenant,
        v.name,
        v.ms / 1000,
        v.cpuCost.toFixed(5),
        v.ramCost.toFixed(5),
        v.total.toFixed(5),
      ]),
    ]
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob([lines.map((line) => line.join(',')).join('\r\n')], { type: 'text/csv' }),
    )
    link.download = 'nimbus-bill.csv'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 500)
  }
  return (
    <>
      <Title
        title="Billing"
        sub="Simulated charges for all running periods. Select a machine to verify each interval."
      >
        {admin && <TenantSelect d={d} all value={tenant} onChange={setTenant} />}
        <button onClick={download} disabled={!items.length}>
          <Download size={16} />
          Export CSV
        </button>
      </Title>
      <div className="metrics three">
        <Metric label="Total charges" value={money(sum(bills, 'total'))} icon={Wallet}>
          As of {time(d.now, true)}
        </Metric>
        <Metric
          label="Current rate"
          value={money(sum(bills, 'rate'))}
          unit="/ hour"
          icon={IndianRupee}
          tone="teal"
        >
          Excludes stopped machines
        </Metric>
        <Metric label="Total runtime" value={duration(sum(bills, 'ms'))} icon={Clock3} tone="blue">
          Sum of all VM sessions
        </Metric>
      </div>
      <Panel
        title="Itemised charges"
        action={
          <span className="fine">
            ₹{d.config.cpuRate}/vCPU-hour · {money(d.config.ramRate)}/GB-hour
          </span>
        }
      >
        {items.length ? (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Machine</th>
                  {admin && <th>Tenant</th>}
                  <th>Running time</th>
                  <th>CPU</th>
                  <th>RAM</th>
                  <th>Total</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <button className="link" onClick={() => open('periods', v)}>
                        {v.name}
                      </button>
                    </td>
                    {admin && <td>{tenantName(d, v.tenant)}</td>}
                    <td>{duration(v.ms)}</td>
                    <td>{money(v.cpuCost)}</td>
                    <td>{money(v.ramCost)}</td>
                    <td>
                      <strong>{money(v.total)}</strong>
                    </td>
                    <td>
                      <RowLink label={'Usage for ' + v.name} onClick={() => open('periods', v)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>No running periods yet.</Empty>
        )}
      </Panel>
      <div className="panel infoBar">
        Charges are calculated to the millisecond, then rounded for display. Stopping or terminating a VM
        ends its session. Migration keeps it running.
      </div>
    </>
  )
}

export function Tenants() {
  const { d, open } = useCloud()
  const [q, setQ] = useState('')
  const rows = d.tenants.filter((t) => matches(q, t.id, t.name))
  return (
    <>
      <Title title="Tenants" sub="Create isolated lab accounts and review their consumption.">
        <button className="primary" onClick={() => open('tenant')}>
          <UserPlus size={17} />
          Add tenant
        </button>
      </Title>
      <section className="panel">
        <div className="toolbar">
          <SearchBox q={q} setQ={setQ} placeholder="Search tenants" />
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Tenant</th>
                <th>Login ID</th>
                <th>Running VMs</th>
                <th>vCPU</th>
                <th>RAM</th>
                <th>Bill</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const vms = d.vms.filter((v) => v.tenant === t.id && v.status === 'Running')
                return (
                  <tr key={t.id}>
                    <td>
                      <div className="inline">
                        <span className="avatar">{initials(t.name)}</span>
                        <strong>{t.name}</strong>
                      </div>
                    </td>
                    <td>{t.id}</td>
                    <td>{vms.length}</td>
                    <td>{sum(vms, 'cpu')}</td>
                    <td>{sum(vms, 'ram')} GB</td>
                    <td>{money(d.bills.find((b) => b.tenant === t.id).total)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {!rows.length && <Empty>No matching tenants.</Empty>}
      </section>
    </>
  )
}
export function Events() {
  const { d, admin } = useCloud()
  const [q, setQ] = useState(''),
    [type, setType] = useState(''),
    [limit, setLimit] = useState(40)
  const rows = d.events
    .filter((e) => (!type || type === e.type) && matches(q, e.name, e.type, e.detail, e.tenant, e.actor))
    .reverse()
  return (
    <>
      <Title title="Event log" sub="VM lifecycle, migrations and administrative changes in local time." />
      <section className="panel">
        <div className="toolbar">
          <SearchBox q={q} setQ={setQ} placeholder="Search events" />
          <Select aria-label="Event type" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All events</option>
            {[...new Set(d.events.map((e) => e.type))].sort().map((type) => (
              <option key={type}>{type}</option>
            ))}
          </Select>
        </div>
        {rows.length ? (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Event</th>
                  <th>Machine</th>
                  <th>Details</th>
                  {admin && <th>Actor</th>}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, limit).map((e) => (
                  <tr key={e.seq}>
                    <td>{date(e.at)}</td>
                    <td>
                      <Badge value={e.type} />
                    </td>
                    <td>
                      {e.name || '—'}
                      {admin && e.tenant && <small>{tenantName(d, e.tenant)}</small>}
                    </td>
                    <td className="wrap">{e.detail}</td>
                    {admin && <td>{e.actor}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length > limit && (
              <button className="more" onClick={() => setLimit(limit + 40)}>
                Show more
              </button>
            )}
          </div>
        ) : (
          <Empty>No matching events.</Empty>
        )}
      </section>
    </>
  )
}

function Group({ g }) {
  const { d, mutate, busy } = useCloud()
  const members = d.vms.filter((v) => v.group === g.id && v.status !== 'Terminated')
  const running = members.filter((v) => v.status === 'Running')
  const [samples, setSamples] = useState({})
  const load = (v) => samples[v.id] ?? g.samples[v.id] ?? 50
  const avg = running.length ? running.reduce((s, v) => s + load(v), 0) / running.length : 0
  return (
    <Panel title={g.name} extra="group" action={<Badge value={running.length ? 'Running' : 'Idle'} />}>
      <p>
        {tenantName(d, g.tenant)} · {g.template.image} · {g.template.cpu} vCPU · {g.template.ram} GB RAM
        per member
      </p>
      <div className="groupStats">
        {[
          ['Group size', members.length + ' / ' + g.max],
          ['Threshold', '> ' + g.threshold + '%'],
          ['Last sample', g.average === null ? 'None' : g.average.toFixed(1) + '%'],
        ].map(([k, v]) => (
          <div key={k}>
            {k}
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      {running.map((v) => (
        <label key={v.id} className="slide">
          <span>{v.name}</span>
          <input
            type="range"
            aria-label={v.name + ' CPU'}
            value={load(v)}
            onChange={(e) => setSamples({ ...samples, [v.id]: Number(e.target.value) })}
            min="0"
            max="100"
          />
          {load(v)}%
        </label>
      ))}
      {!running.length && <p>No running members. Restart a stopped member or create a new group.</p>}
      <div className="split">
        <strong>Average CPU · {avg.toFixed(1)}%</strong>
        <button
          className="primary"
          disabled={busy || !running.length}
          onClick={() =>
            mutate(
              '/api/groups/' + g.id + '/samples',
              'POST',
              { samples: Object.fromEntries(running.map((v) => [v.id, load(v)])) },
              (r) => r.detail,
            )
          }
        >
          <Activity size={16} />
          Apply load
        </button>
      </div>
    </Panel>
  )
}
export function Scaling() {
  const { d, open } = useCloud()
  return (
    <>
      <Title title="Auto-scaling" sub="Simulate a CPU reading for each running member.">
        <button className="primary" onClick={() => open('group')}>
          <Plus size={17} />
          Create group
        </button>
      </Title>
      <div className="panel infoBar">
        When the average exceeds the threshold, the controller adds one VM from the template per sample,
        subject to capacity and the group limit.
      </div>
      {d.groups.length ? (
        <div className="groupGrid">
          {d.groups.map((g) => (
            <Group g={g} key={g.id} />
          ))}
        </div>
      ) : (
        <section className="panel">
          <Empty>Choose a running VM to start your first scaling group.</Empty>
        </section>
      )}
    </>
  )
}
