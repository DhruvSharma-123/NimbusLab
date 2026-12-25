import React, { useState } from 'react'
import { ArrowRight, Sparkles, Leaf } from 'lucide-react'
import {
  api,
  useCloud,
  Modal,
  Submit,
  Specs,
  Badge,
  Err,
  Loading,
  Select,
  TenantSelect,
  date,
  tenantName,
  money,
  duration,
  VmName,
} from './shared'
import { VMButtons } from './Overview'

function Create() {
  const { d, mutate, admin } = useCloud()
  const c = d.config
  const [tenant, setTenant] = useState(d.tenants[0].id)
  const [machine, setMachine] = useState({ name: '', image: c.images[0], cpu: 4, ram: 8 })
  const set = (field) => (e) => setMachine({ ...machine, [field]: e.target.value })
  const [prompt, setPrompt] = useState(''),
    [show, setShow] = useState(false)
  const [pending, setPending] = useState(false),
    [error, setError] = useState(''),
    [label, setLabel] = useState('')
  const cost = Number(machine.cpu) * c.cpuRate + Number(machine.ram) * c.ramRate
  async function suggest() {
    setPending(true)
    setError('')
    setLabel('')
    try {
      const { label, cpu, ram, image } = await api('/api/suggest', 'POST', { prompt })
      setMachine((m) => ({ ...m, cpu, ram, image }))
      setLabel(label + ' template applied. Review the settings below.')
    } catch (e) {
      setError(e.message)
    } finally {
      setPending(false)
    }
  }
  return (
    <Modal
      title="Create virtual machine"
      subtitle={'The ' + d.policy + ' policy will select a host automatically.'}
    >
      <div className="suggest">
        <button type="button" className="link" aria-expanded={show} onClick={() => setShow(!show)}>
          <Sparkles size={17} />
          Suggest a size with AI<span>{show ? '−' : '+'}</span>
        </button>
        {show && (
          <div>
            <div className="inline">
              <input
                aria-label="Workload description"
                placeholder="Linux for a Python lab of 40 students"
                value={prompt}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !pending) suggest()
                }}
                onChange={(e) => setPrompt(e.target.value)}
                maxLength={300}
              />
              <button type="button" disabled={pending || prompt.trim().length < 3} onClick={suggest}>
                {pending ? <Loading /> : 'Suggest'}
              </button>
            </div>
            <p>{label || 'MiniLM runs on the lab server. Your text stays in the lab.'}</p>
            <Err message={error} />
          </div>
        )}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          mutate(
            '/api/vms',
            'POST',
            { ...machine, tenant, cpu: Number(machine.cpu), ram: Number(machine.ram) },
            (v) => v.name + ' is running on ' + v.host + '.',
          )
        }}
      >
        <label>
          VM name
          <input
            required
            autoFocus
            value={machine.name}
            onChange={set('name')}
            maxLength={40}
            placeholder="e.g. python-lab-01"
          />
        </label>
        {admin && (
          <label>
            Tenant
            <TenantSelect d={d} value={tenant} onChange={setTenant} />
          </label>
        )}
        <label>
          Operating system
          <Select value={machine.image} onChange={set('image')}>
            {c.images.map((image) => (
              <option key={image}>{image}</option>
            ))}
          </Select>
        </label>
        <div className="twins">
          <label>
            vCPU
            <input
              type="number"
              required
              min="1"
              max={c.cpuLimit}
              value={machine.cpu}
              onChange={set('cpu')}
            />
          </label>
          <label>
            RAM (GB)
            <input type="number" required min="1" max={c.ram} value={machine.ram} onChange={set('ram')} />
          </label>
        </div>
        <div className="estimate split">
          Estimated rate<strong>{money(cost)} / hour</strong>
        </div>
        <Submit text="Create VM" disabled={pending} />
      </form>
    </Modal>
  )
}

function Action({ kind, v }) {
  const { d, mutate } = useCloud()
  const destinations = d.hosts.filter((h) => h.id !== v.host)
  const fits = (h) => v.cpu <= h.cpuFree && v.ram <= h.ramFree
  const [target, setTarget] = useState(destinations.find(fits)?.id || '')
  const [title, desc] = {
    stop: ['Stop', 'Release CPU and RAM and pause billing. The VM retains its assigned host.'],
    start: [
      'Start',
      'Try the last host first. If it is full, the scheduler will look for another host. Billing resumes when running.',
    ],
    terminate: [
      'Terminate',
      'Release all resources permanently. The usage history stays on the bill. You cannot restart this machine.',
    ],
    migrate: ['Migrate', 'Move this running machine without interrupting its billing period.'],
  }[kind]
  return (
    <Modal title={title + ' ' + v.name + '?'} subtitle={desc}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          mutate('/api/vms/' + v.id, 'PATCH', { action: kind, target }, (result) =>
            kind === 'migrate' ? 'Moved to ' + result.host + '.' : result.name + ' · ' + result.status,
          )
        }}
      >
        <Specs
          items={[
            ['Current host', v.host],
            ['Resources', v.cpu + ' vCPU · ' + v.ram + ' GB RAM'],
          ]}
        />
        {kind === 'migrate' && (
          <>
            <label>
              Destination
              <Select value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="" disabled>
                  Choose a host
                </option>
                {destinations.map((h) => (
                  <option key={h.id} value={h.id} disabled={!fits(h)}>
                    {h.id} · {h.cpuFree} vCPU / {h.ramFree} GB free
                    {!fits(h) ? ' · too small' : h.online ? '' : ' · will power on'}
                  </option>
                ))}
              </Select>
            </label>
            {!destinations.some(fits) && <Err message="No other host has enough free CPU and RAM." />}
          </>
        )}
        <Submit
          text={title + ' VM'}
          danger={kind === 'terminate'}
          disabled={kind === 'migrate' && !destinations.some((h) => h.id === target && fits(h))}
        />
      </form>
    </Modal>
  )
}
function AddTenant() {
  const { mutate } = useCloud()
  return (
    <Modal title="Add tenant" subtitle="Give this login to one class or project group.">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          mutate(
            '/api/tenants',
            'POST',
            Object.fromEntries(new FormData(e.target)),
            (u) => u.name + ' can now sign in.',
          )
        }}
      >
        <label>
          Display name
          <input name="name" required maxLength="40" placeholder="Data Science Lab" />
        </label>
        <label>
          Login ID
          <input name="id" required maxLength="24" placeholder="ds-lab" autoComplete="off" />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            minLength="12"
            maxLength="128"
            autoComplete="new-password"
            placeholder="At least 12 characters"
          />
        </label>
        <Submit text="Add tenant" />
      </form>
    </Modal>
  )
}
function AddGroup() {
  const { mutate, d } = useCloud()
  const options = d.vms.filter((v) => v.status === 'Running' && !v.group)
  return (
    <Modal
      title="Create scaling group"
      subtitle="The first member provides the template for new machines."
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const body = Object.fromEntries(new FormData(e.target))
          mutate(
            '/api/groups',
            'POST',
            { ...body, threshold: Number(body.threshold), max: Number(body.max) },
            'Scaling group created.',
          )
        }}
      >
        <label>
          Group name
          <input name="name" placeholder="web-workers" required maxLength="40" />
        </label>
        <label>
          First member
          <Select name="vm" required>
            {options.map((v) => (
              <option value={v.id} key={v.id}>
                {v.name} · {tenantName(d, v.tenant)}
              </option>
            ))}
          </Select>
        </label>
        {!options.length && <Err message="Create or start a VM outside an existing group first." />}
        <div className="twins">
          <label>
            Threshold (%)
            <input name="threshold" type="number" required min="1" max="99" defaultValue="75" />
          </label>
          <label>
            Max machines
            <input name="max" type="number" required min="2" max="20" defaultValue="4" />
          </label>
        </div>
        <Submit text="Create group" disabled={!options.length} />
      </form>
    </Modal>
  )
}

export default function Dialogs() {
  const { modal, d, mutate, open } = useCloud()
  if (!modal) return null
  const { kind, item } = modal
  if (kind === 'create') return <Create />
  if (kind === 'tenant') return <AddTenant />
  if (kind === 'group') return <AddGroup />
  if (kind === 'consolidate')
    return (
      <Modal
        title="Consolidate hosts?"
        subtitle="Move running VMs to fewer hosts and power off empty ones. Stopped VMs can wake their host when restarted."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            mutate(
              '/api/consolidate',
              'POST',
              {},
              (r) =>
                r.moves +
                ' migrations · ' +
                (r.before - r.after) +
                ' powered off · ' +
                r.saved +
                ' W saved.',
            )
          }}
        >
          <div className="estimate inline">
            <Leaf size={18} />
            Estimated saving per idle host · {d.config.idleWatts} W
          </div>
          <Submit text="Consolidate" />
        </form>
      </Modal>
    )
  if (kind === 'host') {
    const h = d.hosts.find((h) => h.id === item.id)
    const pool = d.vms.filter((v) => v.host === h.id && v.status !== 'Terminated')
    return (
      <Modal title={h.id} subtitle={h.online ? 'Online' : 'Powered off'}>
        <Specs
          items={[
            ['Physical capacity', h.cores + ' cores · ' + h.ramLimit + ' GB'],
            ['Virtual capacity', h.cpuLimit + ' vCPU · ' + h.ramLimit + ' GB'],
            ['Available', h.cpuFree + ' vCPU · ' + h.ramFree + ' GB'],
          ]}
        />
        <h3>Assigned machines ({pool.length})</h3>
        {pool.map((v) => (
          <div key={v.id} className="split machineRow">
            <VmName v={v} />
            <Badge value={v.status} />
          </div>
        ))}
      </Modal>
    )
  }
  if (kind === 'periods') {
    const line = d.bills.flatMap((b) => b.lines).find((l) => l.id === item.id)
    return (
      <Modal title={line.name} subtitle="Only running intervals count towards the bill.">
        <Specs
          items={[
            ['Runtime', duration(line.ms)],
            ['CPU cost', money(line.cpuCost)],
            ['RAM cost', money(line.ramCost)],
            ['Total', money(line.total)],
          ]}
        />
        <h3>Running periods</h3>
        {line.periods.map((p, i) => (
          <div className="period" key={i}>
            <span className="inline">
              {date(p.start)} <ArrowRight size={14} /> {p.end === null ? 'Running' : date(p.end)}
            </span>
            <small>
              {duration((p.end ?? d.now) - p.start)} × {money(p.cpu * p.cpuRate + p.ram * p.ramRate)} per
              hour
            </small>
          </div>
        ))}
      </Modal>
    )
  }
  const v = d.vms.find((v) => v.id === item.id)
  if (kind === 'details') {
    const line = d.bills.flatMap((b) => b.lines).find((l) => l.id === v.id)
    return (
      <Modal title={v.name} subtitle={'Created ' + date(v.created)}>
        <Specs
          items={[
            ['State', <Badge value={v.status} />],
            ['Tenant', tenantName(d, v.tenant)],
            ['Operating system', v.image],
            ['Host', v.host],
            ['Resources', v.cpu + ' vCPU · ' + v.ram + ' GB RAM'],
            ['Running time', duration(line.ms)],
            [
              'Charges',
              <button className="link" onClick={() => open('periods', line)}>
                {money(line.total)} →
              </button>,
            ],
          ]}
        />
        <VMButtons v={v} details={false} />
      </Modal>
    )
  }
  return <Action kind={kind} v={v} />
}
