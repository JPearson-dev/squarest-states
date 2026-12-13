import { describe, expect, it } from 'vitest'
import { gridNelderMead } from '../optimize'

describe('gridNelderMead', () => {
  it('starts from separate dips, not neighboring cells of one', () => {
    // A broad dip near (1, 1) bottoming out at 0.01, and a narrow, deeper one at (3.1, 3.1) that
    // the grid samples worse: every one of the grid's best few cells is in the broad dip.
    const f = (x: number, y: number) =>
      Math.min(0.01 + (x - 1.05) ** 2 + (y - 0.95) ** 2, 50 * ((x - 3.1) ** 2 + (y - 3.1) ** 2))
    const r = gridNelderMead(f, [0, 4], [0, 4], 8, 8, 3)
    expect(r.value).toBeLessThan(1e-6)
    expect(r.x[0]).toBeCloseTo(3.1, 3)
  })
})
