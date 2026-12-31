import { realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { beforeAll } from 'vitest'
import { reverifyWslMappedDrive } from './wsl-mapped-drive-verification'

// Source-level tests skip app startup. An unclassified drive may lead to a stopped WSL distro.
export function classifyTempDriveBeforeTests(): void {
  if (process.platform === 'win32') {
    beforeAll(() => reverifyWslMappedDrive(realpathSync(tmpdir())))
  }
}
