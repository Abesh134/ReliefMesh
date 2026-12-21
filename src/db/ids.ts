import type { ReliefDatabase } from './database.ts'

/** randomUUID only exists on secure origins; getRandomValues covers plain-HTTP LAN testing. */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6]! & 0x0f) | 0x40
  b[8] = (b[8]! & 0x3f) | 0x80
  const hex = Array.from(b, (n) => n.toString(16).padStart(2, '0')).join('')
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
}

/** Random per installation. Says nothing about the person or the hardware. */
export async function getInstallationId(ownDb: ReliefDatabase): Promise<string> {
  return ownDb.transaction('rw', ownDb.meta, async () => {
    const row = await ownDb.meta.get('installationId')
    if (typeof row?.value === 'string') return row.value
    const id = newId()
    await ownDb.meta.add({ key: 'installationId', value: id })
    return id
  })
}
