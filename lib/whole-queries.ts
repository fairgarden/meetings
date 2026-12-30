/** What a database that runs in this process has of what its server uses. */
interface Served<Options> {
  isInTransaction: () => boolean
  execProtocolRawStream: (message: Uint8Array, options: Options) => Promise<unknown>
}

/** Of what a client sends, what is only a part of a query: `Parse`, `Bind`, `Describe`, `Execute`, `Close` and `Flush`, by the letter each starts with. */
const PARTS = new Set([...'PBDECH'].map((letter) => letter.charCodeAt(0)))

/**
 * Have one connection's query done before another's begins. A database that
 * runs in this process is one session, however many connect to it, and its
 * server takes what they send a message at a time. A query with values in it is
 * several messages, so where two connections have waited for a third's
 * transaction to end, theirs come in turns, and one is answered with the
 * other's or fails. That server keeps to a connection for as long as it is in a
 * transaction, so in the middle of a query it is told that it is in one.
 */
export const wholeQueries = <Options, Database extends Served<Options>>(database: Database & Served<Options>): Database => {
  const [isInTransaction, exec] = [database.isInTransaction.bind(database), database.execProtocolRawStream.bind(database)]
  let isInQuery = false
  database.isInTransaction = () => isInQuery || isInTransaction()
  database.execProtocolRawStream = async (message, options) => {
    try {
      return await exec(message, options)
    } finally {
      isInQuery = PARTS.has(message[0])
    }
  }
  return database
}
