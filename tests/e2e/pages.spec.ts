import { expect, test } from '@playwright/test'
import { go, ROUTES, start, type Ctx } from './helper.ts'

const SHOTS = process.env.MP_SHOTS
for (const [name, w, h, theme] of [['1920-sombre', 1920, 1080, 'dark'], ['3440-clair', 3440, 1440, 'light'], ['1280-sombre', 1280, 800, 'dark']] as const) {
  test(`toutes les pages s'affichent sans erreur ni débordement (${name})`, async () => {
    const c: Ctx = await start()
    await c.app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0]!.setContentSize(w!, h!), [w, h])
    if (theme === 'light') await c.page.getByRole('button', { name: 'Thème clair' }).click()
    for (const r of ROUTES) {
      await go(c.page, r)
      await expect(c.page.locator('main h1').first(), r).toBeVisible()
      await expect(c.page.locator('[data-crash]'), r).toHaveCount(0)
      await c.page.waitForTimeout(150)
      const o = await c.page.evaluate(() => { const m = document.querySelector('main')!; const out = m.scrollWidth - m.clientWidth; const clip = [...m.querySelectorAll('button,h1,h2,h3')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > innerWidth + 1 && !e.closest('[class*=overflow-x-auto]') }).map((e) => e.textContent); return { out, clip } })
      expect(o.out, `débordement horizontal sur ${r}`).toBeLessThanOrEqual(1)
      expect(o.clip, `éléments hors écran sur ${r}`).toEqual([])
      if (SHOTS) await c.page.screenshot({ path: `${SHOTS}/${name}${r.replace(/[\/?=]/g, '_')}.png` })
    }
    expect(c.errors).toEqual([])
    await c.app.close()
  })
}
