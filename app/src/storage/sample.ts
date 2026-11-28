// The brief's first prototype: a measured garden with a sunny bed and a narrow shaded bed whose
// soil is unknown. The Fence Bed is 1.6 m wide, narrower than a smooth hydrangea's 1.8 m spread.

import { scaleFromEdge } from '../drawing/scale'
import type { Plan } from '../drawing/plan'

const garden = [{ x: 100, y: 100 }, { x: 700, y: 100 }, { x: 700, y: 900 }, { x: 100, y: 900 }]

export const SAMPLE_NAME = 'Sample garden'

export const SAMPLE_PLAN: Plan = {
  outline: { points: garden, closed: true, scale: scaleFromEdge(garden[0], garden[1], 12, 'm') },
  beds: [
    {
      id: 'sample-sunny', name: 'Sunny Bed', closed: true, sun: 'full', soil: 'loam', drainage: 'well',
      points: [{ x: 150, y: 150 }, { x: 450, y: 150 }, { x: 450, y: 500 }, { x: 150, y: 500 }],
    },
    {
      id: 'sample-fence', name: 'Fence Bed', closed: true, sun: 'shade', soil: 'unknown', drainage: 'moderate',
      points: [{ x: 520, y: 300 }, { x: 600, y: 300 }, { x: 600, y: 850 }, { x: 520, y: 850 }],
    },
  ],
  plantings: [],
}
