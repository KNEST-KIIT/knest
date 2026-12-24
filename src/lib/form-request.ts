/** Forms handle HTTP errors consistently; convert transport failures to the same
 * path so a disconnected request never leaves their controls permanently busy.
 * Never retry a write automatically: the server may already have committed it.
 */
export async function formRequest(
  input: RequestInfo | URL,
  init?: RequestInit & { timeoutMs?: number },
): Promise<Response> {
  const { timeoutMs = 30_000, ...rest } = init ?? {}
  const timeout = AbortSignal.timeout(timeoutMs)
  const signal = rest.signal ? AbortSignal.any([rest.signal, timeout]) : timeout
  try {
    return await fetch(input, { ...rest, signal })
  } catch {
    return Response.json(
      { error: 'We couldn’t confirm that request. Check your connection and try again.' },
      { status: 503 },
    )
  }
}
