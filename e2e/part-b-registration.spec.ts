import { expect, signedIn, test } from './helpers'

test("the salon's page ends with one registration line; an older backend: not told yet", async ({ page, context, api }) => {
  await signedIn(context, api)
  api.registration = { paper: 'GST', number: '36ABCPS1234F1Z5' }
  await page.goto('/salons/s1')
  await expect(page.getByText('Business registration: GST, 36ABCPS1234F1Z5')).toBeVisible()
  api.registration = null
  await page.reload()
  await expect(page.getByText("Business registration: the salon hasn't told us yet")).toBeVisible()
})
