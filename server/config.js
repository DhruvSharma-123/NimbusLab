// One source of truth for the hackathon parameters. Capacities are per host.
export const settings = {
  hostCount: 4,
  cores: 16,
  ram: 32,
  overcommit: 1.5,
  defaultPolicy: 'Best-Fit',
  cpuRate: 3,
  ramRate: 0.5,
  images: ['Ubuntu 24.04', 'Debian 12', 'Fedora 41', 'Windows 11', 'Alpine 3.21'],
  // Energy is an estimate. Assume each idle server consumes 120 W.
  idleWatts: 120,
  policies: ['Best-Fit', 'First-Fit'],
  rollNo: process.env.ROLL_NO || '2500321530068',
  problem: 1,
}
export const cpuLimit = Math.floor(settings.cores * settings.overcommit)
export const hour = 3_600_000
