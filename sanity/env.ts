// Explicit, non-production demo flag. The placeholder IDs are never used to query Sanity.
export const sanityDemo = process.env.NEXT_PUBLIC_FOURBRIDGES_DEMO === '1'

export const apiVersion =
  process.env.NEXT_PUBLIC_SANITY_API_VERSION || '2026-09-11'

export const dataset = sanityDemo ? 'demo' : assertValue(
  process.env.NEXT_PUBLIC_SANITY_DATASET,
  'Missing environment variable: NEXT_PUBLIC_SANITY_DATASET'
)

export const projectId = sanityDemo ? 'demotest' : assertValue(
  process.env.NEXT_PUBLIC_SANITY_PROJECT_ID,
  'Missing environment variable: NEXT_PUBLIC_SANITY_PROJECT_ID'
)

function assertValue<T>(v: T | undefined, errorMessage: string): T {
  if (v === undefined) {
    throw new Error(errorMessage)
  }

  return v
}
