import path from 'node:path'
import { BaseSequencer, type TestSpecification } from 'vitest/node'
import { deal, secondsOf } from './how-long.ts'

const fileOf = ({ moduleId }: TestSpecification) => path.basename(moduleId, '.test.ts')
const takes = (one: TestSpecification) => secondsOf(fileOf(one), one.project.name)

/** Which files `--shard` gives to a part, and in which order it has them: by how long they take, and not by how many there are. */
export class Dealt extends BaseSequencer {
  async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { index, count } = this.ctx.config.shard!
    return deal(files, count, { called: (one) => `${fileOf(one)}, ${one.project.name}`, takes })[index - 1]
  }

  // The longest is not to be the one that all the others wait for.
  async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    if (!this.ctx.config.shard) return super.sort(files)
    return [...files].sort((one, other) => takes(other) - takes(one))
  }
}
