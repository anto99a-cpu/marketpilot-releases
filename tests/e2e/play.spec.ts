import { expect, test } from '@playwright/test'
import { go, invoke, ROUTES, start } from './helper.ts'

const S = process.env.MP_SHOTS
type R = Record<string, unknown> & { id: string }
test('parcours ludique : tri réversible, quête, points déduits du réel, réglage', async () => {
  const c = await start(), p = c.page, list = () => invoke<R[]>(p, 'db:list', 'products')
  await expect(p.getByRole('heading', { name: 'Activité privée ou professionnelle' })).toBeVisible()
  await p.getByRole('button', { name: /50 idées à trier/ }).click()
  const name = () => p.locator('article h2').innerText(), first = await name()
  await p.getByRole('button', { name: 'Garder' }).click()
  await expect(p.getByText('Encore 49')).toBeVisible()
  expect((await list()).find((x) => x.name === first)).toMatchObject({ favorite: true })
  const second = await name(), before = (await list()).find((x) => x.name === second)!.status
  await p.keyboard.press('ArrowLeft')
  await expect(p.getByText('Encore 48')).toBeVisible()
  expect((await list()).find((x) => x.name === second)).toMatchObject({ status: 'rejete' })
  await p.getByRole('button', { name: 'Annuler le dernier choix' }).click()
  await expect(p.getByText('Encore 49')).toBeVisible()
  expect((await list()).find((x) => x.name === second)).toMatchObject({ status: before }) // statut d'origine rendu
  expect(await name()).toBe(second)
  await p.keyboard.press('ArrowDown') // plus tard : rien n'est enregistré
  await expect.poll(name).not.toBe(second)
  await expect(p.getByText('Encore 49')).toBeVisible()
  if (S) await p.screenshot({ path: `${S}/x_tri.png` })
  await p.getByRole('button', { name: 'Toutes les idées' }).click()
  await go(p, '/favoris')
  await p.locator('[data-card]').getByText(first).click()
  await expect(p.getByRole('heading', { name: 'Trouver un fournisseur' })).toBeVisible()
  await p.getByRole('button', { name: 'Ouvrir les offres' }).click()
  await expect(p.getByRole('button', { name: 'Ajouter une offre' })).toBeVisible()
  await go(p, '/lancement')
  await p.getByRole('button', { name: 'Marquer terminée' }).click()
  await expect(p.getByText('Trophée obtenu : Premier pas')).toBeVisible()
  await expect(p.getByRole('button', { name: /Niveau 1, Curieux, 12 points/ })).toBeVisible() // 10 pour l'étape, 2 pour l'idée gardée
  await go(p, '/parametres')
  await p.getByRole('switch', { name: 'Points, trophées et confettis' }).click()
  await p.getByRole('button', { name: 'Enregistrer' }).first().click()
  await expect(p.getByRole('button', { name: /Niveau 1/ })).toHaveCount(0)
  await go(p, '/'); await expect(p.getByRole('heading', { name: 'Trophées' })).toHaveCount(0)
  expect(c.errors).toEqual([])
  await c.app.close()
})
test('aucune page ne se bloque quand les données ou une recherche changent', async () => {
  const c = await start(), p = c.page
  let v = 31
  for (const r of ROUTES.filter((x) => x !== '/navigateur')) {
    await go(p, r)
    await invoke(p, 'settings:set', { maxAcos: v++ })
    const q = p.getByLabel(/^Rechercher dans/).first()
    if (await q.count()) { await q.fill('zz'); await q.fill('') }
    await p.waitForTimeout(120)
    expect(await Promise.race([p.evaluate(() => 'vivante'), new Promise((ok) => setTimeout(() => ok('bloquée'), 3000))]), r).toBe('vivante')
  }
  await go(p, '/parametres'); await p.getByLabel('Nom commercial').fill('Essai')
  await expect(p.getByLabel('Nom commercial')).toHaveValue('Essai')
  await go(p, '/produits'); await p.getByLabel('Lignes par page').selectOption('25'); await p.getByRole('button', { name: 'Page suivante' }).click()
  await expect(p.getByText('2 / 2')).toBeVisible()
  await p.getByLabel(/^Rechercher dans/).fill('valise'); await expect(p.locator('[data-row]').first()).toBeVisible() // retour en page 1
  expect(c.errors).toEqual([]); await c.app.close()
})
