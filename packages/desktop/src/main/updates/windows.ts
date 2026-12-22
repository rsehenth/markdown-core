import { spawn } from 'node:child_process'
import { UpdateFailure } from './github'

export function launchNsisUpdate(file: string, reportFailure: () => void): void {
  // The update flag keeps NSIS in its upgrade path, including association preservation.
  const installer = spawn(file, ['--updated'], { detached: true, stdio: 'ignore' })
  const started = installer.pid !== undefined
  installer.once('error', () => {
    // A missing PID is reported synchronously so shutdown can display the error.
    if (started) reportFailure()
  })
  if (!started) throw new UpdateFailure('install')
  installer.unref()
}
