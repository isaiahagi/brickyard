/** Serializes async read-modify-write operations, including after a rejected write. */
export function serialQueue(): <T>(task: () => Promise<T> | T) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve()
  return <T>(task: () => Promise<T> | T): Promise<T> => {
    const next = tail.then(task)
    tail = next.catch(() => undefined)
    return next
  }
}
