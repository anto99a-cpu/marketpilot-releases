import { expect, test } from '@playwright/test'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { go, invoke, start } from './helper.ts'

const S = process.env.MP_SHOTS
test('mise à jour : proposée, empreinte contrôlée, sauvegarde avant installation, jamais automatique', async () => {
  const exe = Buffer.alloc(300000, 'x'); let sha = 'AAAA', version = '9.9.9'; const hits: string[] = []
  const srv = createServer((q, r) => {
    const p = q.url!.split('?')[0]!; hits.push(p)
    if (/^\/latest(-linux)?\.yml$/.test(p)) return void r.end(`version: ${version}\nfiles:\n  - url: MarketPilot-Setup.exe\n    sha512: ${sha}\n    size: ${exe.length}\npath: MarketPilot-Setup.exe\nsha512: ${sha}\nreleaseNotes: "<ul><li>Nouvelle page</li><li>Correction &amp; tri</li></ul><script>x</script>"\nreleaseDate: '2027-01-01T00:00:00.000Z'\n`)
    if (p === '/MarketPilot-Setup.exe') { r.setHeader('content-length', exe.length); return void r.end(exe) }
    r.statusCode = 404; r.end()
  })
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok))
  const c = await start(undefined, { MP_UPDATE_URL: `http://127.0.0.1:${(srv.address() as AddressInfo).port}` }), p = c.page
  const btn = p.getByRole('button', { name: 'Mise à jour disponible' })
  await expect(btn).toBeVisible()
  await p.waitForTimeout(500); expect(hits).not.toContain('/MarketPilot-Setup.exe') // rien sans clic
  await btn.click()
  await expect(p.getByRole('dialog')).toContainText('• Correction & tri')
  if (S) await p.screenshot({ path: `${S}/x_maj.png` })
  await p.getByRole('button', { name: 'Mettre à jour et redémarrer' }).click()
  await expect(p.getByText(/fichier non conforme/)).toBeVisible() // mauvaise empreinte
  await expect(invoke(p, 'update:install')).rejects.toThrow(/Aucune mise à jour prête/)
  sha = createHash('sha512').update(exe).digest('base64')
  await p.getByRole('button', { name: 'Plus tard' }).click()
  await go(p, '/parametres')
  await p.getByRole('button', { name: 'Vérifier maintenant' }).click()
  await expect(p.getByText('Version 9.9.9 disponible')).toBeVisible()
  if (S) await p.screenshot({ path: `${S}/x_param.png` })
  expect(await invoke(p, 'update:download')).toMatchObject({ status: 'pret' })
  // Fenêtre fermée : pas de redémarrage imposé.
  await expect(p.getByRole('button', { name: 'Redémarrer pour mettre à jour' })).toBeVisible()
  expect(await invoke<unknown[]>(p, 'backup:list')).toHaveLength(1)
  await c.app.close(); srv.close()
  const d = await start(c.dir)
  expect(await invoke(d.page, 'update:state')).toMatchObject({ status: 'indisponible' })
  await d.app.close(); void version
})
