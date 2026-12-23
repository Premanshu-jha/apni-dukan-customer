/* The Android app's web view enlarges the letters inside a drawing with the phone's text size: asked smaller. */
it('leaves the size alone where it can’t be measured', async () => {
  const { textZoom } = await import('./zoom')
  expect(textZoom()).toBe(1)
})
