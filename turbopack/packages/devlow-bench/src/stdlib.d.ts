// Minimal ambient declarations for the @stdlib packages we use.
// Only the entry points used by src/statistics.ts are declared.
declare module '@stdlib/stats-ttest2' {
  interface TTest2Result {
    statistic: number
    pValue: number
    df: number
    xmean: number
    ymean: number
    ci: [number, number]
    alpha: number
    alternative: string
    rejected: boolean
    method: string
    nullValue: number
    print(options?: { digits?: number; decision?: boolean }): string
  }
  function ttest2(
    x: number[],
    y: number[],
    options?: {
      alpha?: number
      alternative?: 'two-sided' | 'less' | 'greater'
      difference?: number
      variance?: 'unequal' | 'equal'
    }
  ): TTest2Result
  export default ttest2
}

declare module '@stdlib/stats-ranks' {
  function ranks(
    arr: number[] | Float64Array | Float32Array,
    options?: { method?: 'average' | 'min' | 'max' | 'dense' | 'ordinal' }
  ): number[]
  export default ranks
}

declare module '@stdlib/stats-base-dists-normal-cdf' {
  function cdf(x: number, mean: number, sd: number): number
  export default cdf
}
