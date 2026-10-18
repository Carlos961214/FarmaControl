// El frontend solo habla con el core-service (NestJS), nunca con Hasura.
const BASE_URL = import.meta.env.VITE_CORE_API_URL ?? 'http://localhost:3000/api'

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`)
  if (!res.ok) throw new Error(`Error ${res.status} en ${path}`)
  return res.json() as Promise<T>
}
