export const PRESETS = {
  'Parangolé 1': `const P = [
  [[0.16, 0.05, 0.03], [0.94, 0.2, 0.05], [0.98, 0.8, 0.12], [0.1, 0.52, 0.34], [0.25, 0.14, 0.08]],
  [[0.04, 0.06, 0.16], [0.14, 0.26, 0.8], [0.98, 0.7, 0.1], [0.95, 0.45, 0.1], [0.1, 0.1, 0.2]],
  [[0.05, 0.12, 0.08], [0.1, 0.48, 0.28], [0.85, 0.2, 0.45], [0.9, 0.12, 0.08], [0.2, 0.06, 0.12]],
]
const c = i => [0, 1, 2].map(j => () => P[group % 3][i][j])
const apart = () => Math.min(1, Math.min(gap, 1 - gap) * 6)
const wide = () => Math.min(1, Math.abs(spread - 1) * 100)

solid(...c(0))
  .layer(
    solid(...c(1))
      .mask(
        shape(4, 1.3, 0.002)
          .scale(1, 0.8, 1.7)
          .rotate(() => -0.35 + Math.sin(time * 0.06) * 0.12 + (rank - 1) * 0.06)
          .scrollX(-0.24)
      )
  )
  .layer(
    solid(...c(2))
      .mask(
        shape(4, 1.1, 0.002)
          .scale(() => 1 + wide() * 0.5, 0.65, 1.9)
          .rotate(() => 0.2 + Math.sin(time * 0.08) * 0.2 + apart() * 1.4)
          .scrollX(() => apart() * 0.5 - 0.1)
      )
  )
  .layer(
    solid(...c(3))
      .mask(
        shape(4, 1.0, 0.002)
          .scale(() => 1 + level * 0.15, 0.48, 1.75)
          .rotate(() => -0.55 + Math.cos(time * 0.09) * 0.25 - apart() * 0.8)
          .scrollX(0.2)
      )
  )
  .layer(
    solid(...c(4))
      .mask(
        shape(4, 0.95, 0.002)
          .scale(1, 0.2, 1.9)
          .rotate(() => 0.9 + Math.sin(time * 0.07) * 0.1 - apart() * 1.2)
          .scrollY(() => phase)
      )
  )
  .mult(
    osc(90, 0, 0)
      .rotate(0.3)
      .contrast(0.25)
      .brightness(0.7),
    0.18
  )
  .out(o0)`,
  'Parangolé 2': `const P = [
  [[0.19, 0.05, 0.01], [0.95, 0.35, 0.01], [1, 0.75, 0.02], [1, 0.94, 0.15]],
  [[0.03, 0.05, 0.16], [0.14, 0.26, 0.8], [0.95, 0.45, 0.1], [0.98, 0.8, 0.2]],
  [[0.03, 0.12, 0.07], [0.1, 0.48, 0.28], [0.85, 0.2, 0.45], [0.95, 0.75, 0.65]],
]
const c = i => [0, 1, 2].map(j => () => P[group % 3][i][j])
const apart = () => Math.min(1, Math.min(gap, 1 - gap) * 6)
const wide = () => Math.min(1, Math.abs(spread - 1) * 100)
const lean = () => Math.sin(ahead) * 0.15

solid(...c(0))
  .layer(
    shape(4, 0.5, 0.001)
      .scale(1, 0.6, 2)
      .rotate(() => 0.1 + lean())
      .scrollX(() => Math.sin(time * 0.2 + apart() * 1.5) * 0.15)
      .luma()
      .color(...c(1))
  )
  .layer(
    shape(4, 0.45, 0.001)
      .scale(1, 0.4, 1.5)
      .rotate(() => -0.15 - lean())
      .scrollX(() => Math.cos(time * 0.3 + apart() * 3) * 0.25)
      .luma()
      .color(...c(2))
  )
  .layer(
    shape(4, () => 0.3 + wide() * 0.2, 0.001)
      .scale(1, 0.5, 2)
      .scrollX(() => Math.sin(time * 0.4 + apart() * 4.5) * 0.35)
      .scrollY(() => phase)
      .luma()
      .color(...c(3))
  )
  .out(o0)`,
  'Parangolé 3': `const P = [
  [[0.88, 0.81, 0.68], [0.85, 0.06, 0.03], [0.12, 0.08, 0.06], [1, 0.75, 0.02]],
  [[0.9, 0.8, 0.6], [0.14, 0.26, 0.8], [0.12, 0.08, 0.06], [0.95, 0.45, 0.1]],
  [[0.85, 0.85, 0.75], [0.1, 0.48, 0.28], [0.12, 0.08, 0.06], [0.85, 0.2, 0.45]],
]
const c = i => [0, 1, 2].map(j => () => P[group % 3][i][j])
const apart = () => Math.min(1, Math.min(gap, 1 - gap) * 6)
const wide = () => Math.min(1, Math.abs(spread - 1) * 100)

solid(...c(0))
  .layer(
    shape(4, 0.62, 0.001)
      .scale(() => 1 + wide() * 0.3, 0.55, 1.2)
      .rotate(() => 0.15 + cycle * 0.04)
      .repeat(3, 2, 0.5, 0)
      .luma(0.5, 0.001)
      .color(...c(1))
  )
  .layer(
    shape(4, 0.4, 0.001)
      .scale(1, 1.4, 0.35)
      .rotate(() => -0.2 - cycle * 0.02 + apart() * 1.5)
      .repeat(3, 3)
      .scrollX(() => 0.12 + apart() * 0.25)
      .luma(0.5, 0.001)
      .color(...c(2))
  )
  .layer(
    shape(4, 0.5, 0.001)
      .scale(() => 0.8 + apart() * 0.5, 0.5, 2)
      .rotate(() => cycle * 0.06)
      .scrollY(() => phase)
      .luma(0.5, 0.001)
      .color(...c(3))
  )
  .mult(
    osc(100, 0, 0)
      .rotate(0.35),
    0.1
  )
  .out(o0)`,
  'Parangolé 4': `const P = [
  [[0.08, 0.02, 0.015], [0.35, 0.18, 0.08], [0.9, 0.8, 0.65], [0.95, 0.13, 0.03], [1, 0.72, 0.05]],
  [[0.02, 0.03, 0.08], [0.12, 0.14, 0.3], [0.85, 0.82, 0.75], [0.14, 0.26, 0.8], [0.95, 0.45, 0.1]],
  [[0.02, 0.06, 0.04], [0.1, 0.25, 0.15], [0.88, 0.85, 0.72], [0.1, 0.48, 0.28], [0.85, 0.2, 0.45]],
]
const c = i => [0, 1, 2].map(j => () => P[group % 3][i][j])
const apart = () => Math.min(1, Math.min(gap, 1 - gap) * 6)
const wide = () => Math.min(1, Math.abs(spread - 1) * 100)
const wind = () => 0.01 + wide() * 0.05
const frame = r => shape(4, r, 0.002).scale(1, 0.84, 1.1).rotate(0.05)

solid(...c(0))
  .layer(solid(...c(1)).mask(frame(0.74)))
  .layer(solid(...c(2)).brightness(-0.4).mask(frame(0.71)))
  .layer(
    noise(80, 0.02)
      .thresh(0.15, 0.05)
      .color(...c(4))
      .mask(
        shape(4, 0.5, 0.002)
          .scale(1, 0.86, 1.14)
          .rotate(() => 0.05 - apart() * 0.5)
          .scrollX(() => -apart() * 0.12)
      )
      .luma(0.08, 0.02)
  )
  .layer(
    noise(100, 0.04)
      .thresh(0.3, 0.05)
      .color(...c(3))
      .mask(
        shape(4, 0.5, 0.002)
          .scale(1, 0.86, 1.14)
          .rotate(() => 0.05 + apart() * 0.5)
          .scrollX(() => apart() * 0.12)
      )
      .luma(0.08, 0.02)
  )
  .layer(
    solid(...c(2))
      .mask(
        shape(3, () => 0.04 + apart() * 0.18, 0.002)
          .rotate(() => 0.6 + Math.sin(time * 0.05) * 0.1)
          .scrollX(() => 0.2 + Math.sin(ahead) * 0.05)
          .scrollY(-0.28)
      )
  )
  .layer(
    solid(1, 0.95, 0.8)
      .brightness(-0.15)
      .mask(osc(62.83, 0, 0).scrollX(() => phase * 0.1).thresh(0.9, 0.01).mult(frame(0.72)))
  )
  .modulate(noise(2, 0.03), wind)
  .out(o0)`,
};
