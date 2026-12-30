/** Whether that is an id, as the database makes them. It is asked of anything else that comes in an address or a cookie only to say no with an error. */
const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
export const isId = (said: string): boolean => ID.test(said)
