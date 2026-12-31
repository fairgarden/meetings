import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Reporter, TestModule, TestSpecification, Vitest } from 'vitest/node'

/** A test file on one of its days, as `decisions, an afternoon in May`. */
export interface Ran {
  what: string
  file: string
  day: string
  seconds: number
}
/** What a part leaves behind: what there is in all, and what of it ran here. */
export interface Part {
  part: number
  of: number
  all: string[]
  ran: Ran[]
}

const fileOf = (moduleId: string) => path.basename(moduleId, '.test.ts')
const whatOf = ({ moduleId, project }: TestSpecification | TestModule) => `${fileOf(moduleId)}, ${project.name}`

/** Writes down which files ran in this part, and how long each took, for `check.ts`. */
export default class WhatRan implements Reporter {
  private vitest!: Vitest

  onInit(vitest: Vitest) {
    this.vitest = vitest
  }

  async onTestRunEnd(modules: readonly TestModule[]) {
    const { root, shard } = this.vitest.config
    const kept: Part = {
      part: shard?.index ?? 1,
      of: shard?.count ?? 1,
      all: (await this.vitest.globTestSpecifications()).map(whatOf).sort(),
      ran: modules
        .filter((one) => one.state() !== 'queued' && one.state() !== 'pending')
        .map((one) => ({ what: whatOf(one), file: fileOf(one.moduleId), day: one.project.name, seconds: Math.round(one.diagnostic().duration / 1000) })),
    }
    const folder = path.join(root, 'test-results')
    mkdirSync(folder, { recursive: true })
    writeFileSync(path.join(folder, `ran-${kept.part}.json`), JSON.stringify(kept))
  }
}
